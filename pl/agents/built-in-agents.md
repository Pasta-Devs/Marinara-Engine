# Agenci do pobrania: przegląd pakietów

Ten przewodnik wymienia oficjalnych agentów od twórców aplikacji Marinara Engine, dostępnych w sekcji **Agents → Agent organizer** (agenci, organizowanie agentów), z podziałem na grupy, w których pojawiają się w **Ustawienia czatu → Agenci**. **Agent organizer** dzieli tych samych agentów na własne sekcje, takie jak **Chat games** (gry czatowe) i **Adventure tools** (narzędzia przygody). Świeża instalacja nie zawiera żadnych agentów. Ich źródła i katalog są publicznie dostępne w repozytorium [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Przy każdym agencie znajdziesz opis tego, co robi, kiedy się uruchamia, gdzie działa i jakie ma najważniejsze ustawienia. O instalacji i włączaniu agentów przeczytaj najpierw w przewodniku [Agenci: pomocnicy AI](agents-overview.md).

## Jak czytać ten przegląd

Zainstaluj agenta z **Agent organizer**, a potem dodaj go do każdego czatu, w którym ma działać. Agentów konfiguruje się osobno dla każdego czatu, a nie dla karty postaci. Instalację, aktualizowanie, konfigurację dla pojedynczego czatu i koszty opisuje przewodnik [Agenci: pomocnicy AI](agents-overview.md).

Każda pozycja pokazuje te same szybkie informacje.

- **Faza** lub **Integracja**: kiedy uruchamia się agent działający w potoku generowania: **Pre-generation**, **Parallel** lub **Post-processing** (zobacz [Kiedy działają agenci](agents-overview.md#when-agents-run)). Pakiety funkcji, takie jak World Maps, Calls i gry w trybie Conversation, zamiast tego wpinają się w swój ekran czatu. Aplikacje otwierają się we własnej zakładce **Home** (ekran główny).
- **Gdzie działa**: tryby czatu, które przyjmują danego agenta. Większość agentów działa w trybie Roleplay.
- **Najważniejsze ustawienia**: ustawienia, które najprawdopodobniej zmienisz, na karcie agenta w panelu **Chat settings** (ustawienia czatu).

Odstęp uruchamiania sprawia, że agent działa raz na kilka wiadomości użytkownika i asystenta, a nie po każdej wiadomości. Można go ustawić maksymalnie na 100. Odstęp dla agenta Illustrator ustawia się osobno dla każdego czatu; zobacz [Ustawianie częstotliwości rysowania](../media/illustrator-agent.md#control-how-often-it-draws).

<a id="activation-keywords-and-questions"></a>

### Słowa kluczowe i pytania aktywacyjne

Większość agentów potoku ma tę samą sekcję **Activation keywords** (słowa wyzwalające) co [agenci własni](custom-agents.md#activation-keywords). Wypełnij ją, aby pomijać agenta w turach, w których nie ma nic do zrobienia. Na przykład w przypadku agenta Prose Guardian wpisz te same słowa co na liście **Banned words** i ustaw **Scan depth** na 1. Agent uruchomi się tylko wtedy, gdy jedno z nich pojawi się w nowej odpowiedzi. Dopasowanie obejmuje dowolny fragment słowa i ignoruje wielkość liter, więc `voss` pasuje także do `Vossberg`. Kosztem jest tylko dodatkowe uruchomienie. Zamiast słów możesz użyć [pytania wyzwalającego](custom-agents.md#activation-questions), na które model Decision odpowiada tak lub nie.

Pozostaw sekcję pustą, a agent będzie działać w każdej turze, na którą pozwala jego harmonogram. Tracker, który pominie turę, zachowa ostatni stan do następnego uruchomienia. Storyboard, Illustrator, Knowledge Retrieval i Knowledge Router mają własne reguły aktywacji i nie pokazują tej sekcji.

<a id="apps"></a>

## Aplikacje

Aplikacje mają własną zakładkę w **Home**. Korzystasz z nich osobno, zamiast dodawać je do czatu. Po instalacji każda z nich prosi o ponowne uruchomienie.

### Noodle

Dodaje opcjonalną lokalną publiczną oś czasu Noodle we własnej zakładce **Home**. Nie działa w potoku agentów czatu.

- **Integracja**: pakiet funkcji z lokalnymi trasami, procesami generowania i multimediów oraz harmonogramami w tle.
- **Gdzie działa**: Home, z opcjonalnym kontekstem przenoszonym z czatów Conversation, Roleplay i Game.
- **Najważniejsze ustawienia**: zainstaluj go z **Agents → Agent organizer** i uruchom aplikację ponownie, gdy pojawi się taka prośba. W Noodle ustawiasz zaproszone konta, połączenia tekstowe i obrazowe, odświeżanie osi czasu, losowych użytkowników oraz przenoszenie treści do czatów.
- **Dane**: odinstalowanie usuwa zakładkę i po ponownym uruchomieniu zatrzymuje harmonogramy. Twoje dane Noodle zostają na wypadek późniejszej ponownej instalacji.
- **Pełny przewodnik**: [Noodle: wbudowana oś czasu społecznościowa](noodle.md).

### Slurp

Prywatna aplikacja społecznościowa dla twoich postaci. Zamieniaj postacie i persony w twórców (Creators), publikuj zdjęcia publiczne lub zablokowane i patrz, jak symulowana publiczność obserwuje, subskrybuje, kupuje, komentuje i wysyła wiadomości. Domyślnie jest nastawiona na treści dla dorosłych. Wszystko jest symulowane: ceny są fikcyjne i nie dochodzi do żadnych prawdziwych płatności.

- **Integracja**: aplikacja we własnej zakładce **Slurp** w **Home**.
- **Gdzie działa**: Home.
- **Najważniejsze ustawienia**: zainstaluj ją, uruchom aplikację ponownie, gdy pojawi się prośba, a potem otwórz **Home → Slurp**. Żeby postacie z czatu pamiętały ostatnie wpisy i wiadomości z zakładki Slurp, włącz **Include Slurp activity** (uwzględnianie aktywności w Slurp) w **Chat settings** tego czatu, w sekcji **Connected chats** (połączone czaty). W ustawieniach Slurp przenoszenie treści do czatów musi być też włączone dla tego trybu czatu. **Slurp settings → Autopurge** (ustawienia Slurp, automatyczne czyszczenie) usuwa stare multimedia Slurp, żeby oszczędzać miejsce. Domyślnie jest wyłączone.
- **Pełny przewodnik**: [Przewodnik pakietu Slurp](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/slurp2/README.md).

### Gacha Forge

Gra typu gacha zbudowana na podstawie świata, który opiszesz. Oferuje banery do losowania, postacie, których opisy i ilustracje tworzy model, rozdziały fabuły opowiadane przez narratora w stylu powieści wizualnej oraz bitwy, ekwipunek i wydarzenia. Lorebooki mogą dostarczyć szczegółów o świecie, ale wystarczy też scenariusz napisany ręcznie.

- **Integracja**: aplikacja we własnej zakładce **Gacha Forge** w **Home**.
- **Gdzie działa**: Home.
- **Najważniejsze ustawienia**: zainstaluj ją, uruchom aplikację ponownie, gdy pojawi się prośba, a potem otwórz **Home → Gacha Forge**. Odinstalowanie usuwa zakładkę po ponownym uruchomieniu.
- **Pełny przewodnik**: [Przewodnik pakietu Gacha Forge](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/gacha-forge/README.md).

### Modern Life Sim

Symulacja życia. Żyjesz w małym miasteczku według zegara: trzeba utrzymać pracę, płacić rachunki oraz pilnować energii i głodu. Ludzie wokół ciebie pochodzą z twoich kart postaci, a ważne sceny opowiada narrator w stylu powieści wizualnej.

> **Uwaga:** Modern Life Sim to na razie abandonware, czyli projekt bez opieki. Aktualizacji nie będzie, dopóki nie wróci osoba, która go prowadziła, albo nie przejmie go ktoś inny.

- **Integracja**: aplikacja we własnej zakładce **Life Sim** w **Home**.
- **Gdzie działa**: Home.
- **Dostępność**: może ją zainstalować każdy, począwszy od wydania Marinara Engine po **2.5.4** (Capability API 1.877, poniżej 4.0.0). Starsza wersja aplikacji jej nie oferuje i zachowuje tę wersję, którą ma.
- **Najważniejsze ustawienia**: zainstaluj ją, uruchom aplikację ponownie, gdy pojawi się prośba, a potem otwórz **Home → Life Sim**. Wymaga połączenia tekstowego. Połączenie obrazowe jest opcjonalne: bez niego miejsca pokazują ilustrowane karty. Opcjonalne moduły pozostają wyłączone, dopóki nie włączysz ich dla danego życia. Moduł **Adult** (dla dorosłych) prosi o potwierdzenie pełnoletności.
- **Na innym urządzeniu**: jeśli Life Sim informuje, że urządzenie potrzebuje sekretu administratora, zobacz [Sekcja Admin access i działania uprzywilejowane](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- **Pełny przewodnik**: [Przewodnik pakietu Modern Life Sim](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/packages/modern-life-sim/README.md).

### Story Writer

Książka, którą piszesz wspólnie z modelem. Ustaw fabułę, obsadę i lorebooki na pasku bocznym, zostaw instrukcje autorskie na karteczce, a model napisze kolejny rozdział, gdy o to poprosisz. Możesz kliknąć dowolne miejsce w tekście, żeby je zmienić, albo samodzielnie napisać pierwszy rozdział.

- **Integracja**: aplikacja we własnej zakładce **Story Writer** w **Home**.
- **Gdzie działa**: Home.
- **Najważniejsze ustawienia**: zainstaluj ją, uruchom aplikację ponownie, gdy pojawi się prośba, a potem otwórz **Home → Story Writer** i wybierz połączenie tekstowe na pasku bocznym. Historie są zapisywane na twoim serwerze Marinara. Możesz zaczynać nowe, wracać do starych i pobierać je jako Markdown albo zwykły tekst.
- **Pełny przewodnik**: [Przewodnik pakietu Story Writer](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/packages/story-writer/README.md).

### Otome Hearth

Jednoosobowa gra otome zbudowana z twoich postaci. Obiekty westchnień (love interests) pamiętają twoje wybory, wysyłają ci wiadomości i chodzą z tobą na randki, a za Starlight zdobywany w grze odblokowujesz poboczne historie i stroje. Nie ma tu płatności prawdziwymi pieniędzmi ani liczników wytrzymałości.

- **Integracja**: aplikacja we własnej zakładce **Otome Hearth** w **Home**.
- **Gdzie działa**: Home.
- **Dostępność**: wymaga aplikacji Marinara Engine w wersji **2.5.1+** (poniżej 4.0.0). Prosi o dostęp do połączeń sieciowych, tras serwera, pamięci lokalnej i interfejsu zakładki **Home**.
- **Najważniejsze ustawienia**: zainstaluj ją, uruchom aplikację ponownie, gdy pojawi się prośba, a potem otwórz **Home → Otome Hearth**. W samej aplikacji ustawiasz biblie postaci, limity treści **Lines & veils** (granice i zasłony) oraz opcjonalne śledzenie **Remind me** (przypomnij mi).
- **Pełny przewodnik**: [Przewodnik pakietu Otome Hearth](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/otome-forge/README.md).

### Saucelings

Wirtualne zwierzątko w **Home → Saucelings** i w widgetach Home. Wybierz jedną ze swoich postaci na opiekuna: karmi zwierzątko, bawi się z nim i je przytula według własnego harmonogramu. Ty zajmujesz się zwierzątkiem, gdy opiekun tego nie robi.

- **Integracja**: aplikacja we własnej zakładce **Saucelings** i widgety Home w **Home**.
- **Gdzie działa**: Home.
- **Dostępność**: wymaga aplikacji Marinara Engine w wersji **2.5.0+** (poniżej 4.0.0). Prosi o dostęp do kontekstu promptu czatu, tras serwera, pamięci lokalnej oraz interfejsów zakładki i widgetów **Home**.
- **Najważniejsze ustawienia**: zainstaluj ją, uruchom aplikację ponownie, gdy pojawi się prośba, a potem otwórz **Home → Saucelings**, żeby opiekować się zwierzątkiem w sekcjach **Nook** (kącik), **Journal** (dziennik), **Album**, **Menagerie** (menażeria) i **Settings** (Ustawienia).
- **Pełny przewodnik**: [Przewodnik pakietu Saucelings](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/saucelings/README.md).

## Agenci piszący

Agenci piszący kształtują fabułę albo sam tekst. Dodają wskazówki przed odpowiedzią lub porządkują odpowiedź po jej wygenerowaniu.

### Prose Guardian

Przepisuje ostatnią odpowiedź, usuwając zakazane słowa i powtórzenia, bez zmiany sensu. Użyj go, żeby model przestał powtarzać te same zwroty albo nadużywać jakiegoś słowa.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: pola tekstowe **Banned words** (zakazane słowa, domyślnie `ozone`), **Prefer in writing** i **Remove from writing**. Przełącznik **Hold message until rewrite** (domyślnie włączony) ukrywa odpowiedź do czasu zakończenia poprawek. Gdy przełącznik jest wyłączony, najpierw pojawia się pierwotna odpowiedź, a potem zastępuje ją poprawiona wersja.

### Continuity Checker

Naprawia w ostatniej odpowiedzi konkretne błędy logiczne, na przykład postać w dwóch miejscach naraz albo rozjechaną oś czasu. Gdy znajdzie problemy, poprawia odpowiedź i wymienia poprawki w **Agent activity** (aktywność agentów).

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: przełącznik **Hold message until rewrite**.

### Card Evolution Auditor

Obserwuje, jak postać zmienia się w trakcie gry, i proponuje zmiany w jej karcie postaci. Nigdy nie edytuje niczego samodzielnie. Każda propozycja otwiera okno **Review character card updates** (przegląd zmian w karcie postaci), w którym można ją przyjąć albo odrzucić.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: domyślnie działa raz na 8 wiadomości użytkownika i asystenta. Zobacz [Zatwierdzanie zapisów agentów i Agent suite](approvals-and-agent-suite.md).

### Narrative Director

Tworzy jednorazowe popchnięcie fabuły, gdy o to poprosisz. Kiedy ten agent jest aktywny na czacie w trybie Roleplay, pojawia się przycisk **Push story** (popchnij fabułę). Kliknij go, żeby następna odpowiedź rozwinęła fabułę albo dodała niespodziankę.

- **Faza**: Pre-generation.
- **Gdzie działa**: tylko Roleplay.
- **Najważniejsze ustawienia**: nie ma ustawienia popychania fabuły. Kliknij **Push story** nad polem wiadomości i wybierz **Naturalnie** (rozwinięcie bieżących wątków) lub **Losowo** (dodanie prawdopodobnej niespodzianki) dla następnej odpowiedzi. Agent może też prowadzić ukryty wątek długoterminowy o nazwie **Secret plot**. Zobacz [Narrative Director i Secret plot](../roleplay/narrative-director.md).

### Knowledge Retrieval

Przed odpowiedzią przegląda wybrane przez ciebie lorebooki oraz wgrane pliki. Streszcza istotne fragmenty i dokłada to streszczenie do promptu. Lorebook to zbiór faktów o twoim świecie, które tworzą tło fabuły. To lekkie wyszukiwanie, które nie wymaga osobnej bazy danych.

- **Faza**: Pre-generation.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: **Use chat-active lorebooks** (używaj lorebooków aktywnych na czacie), lista wyboru **Fixed source lorebooks** oraz wgrywanie plików. Nie uruchamiaj go razem z agentem Knowledge Router, bo ich zadania się pokrywają. Zobacz [Źródła wiedzy](knowledge-sources.md).

### Knowledge Router

Tańsza alternatywa dla agenta Knowledge Retrieval. Czyta krótkie opisy wpisów w twoich lorebookach i dokłada pasujące wpisy słowo w słowo. Działa najlepiej, gdy wpisy mają dobre opisy.

- **Faza**: Pre-generation.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: **Use chat-active lorebooks** i lista wyboru **Fixed source lorebooks**. Plakietka pokrycia pokazuje, jaki procent wpisów źródłowych ma opis. Zobacz [Źródła wiedzy](knowledge-sources.md).

## Agenci śledzący

Agenci śledzący prowadzą na bieżąco zapis sceny, postaci i twoich statystyk. **Add as prompt section** (dodaj jako sekcję promptu) dokłada najnowszy wynik agenta do promptu, dzięki czemu model zachowuje spójność. Ta opcja jest domyślnie włączona dla każdego trackera oprócz Expression Engine, Background, Quartermaster, Relationship Tracker i Memory Nag. Trzy ostatnie same dodają swój kontekst.

### World State

Śledzi datę, godzinę, pogodę, miejsce, temperaturę i twoje własne pola świata. Dzięki temu scena zostaje osadzona w konkretach, a model nie zapomina, gdzie i kiedy dzieje się fabuła.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: **Add as prompt section** (domyślnie włączone).

### Expression Engine

Odczytuje emocje z ostatniej odpowiedzi i dobiera pasujący sprite lub wyraz twarzy postaci. Sprite to obrazek postaci pokazywany na scenie. Przydaje się do stojących ilustracji postaci, które zmieniają się razem z nastrojem.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: **Sprite source** (źródło sprite'ów) z opcjami **Expressions**, **Full-body** albo obiema naraz, przełącznik **Expression avatars**, lista wyboru **Sprite owners** oraz suwaki rozmiaru i przezroczystości. Zobacz [Sprite'y postaci](../characters/sprites.md).

### Quest Tracker

Zarządza celami zadań, ich ukończeniem i nagrodami. Sięgnij po niego w rozgrywce przygodowej, gdy przydaje się widoczna lista zadań.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: **Add as prompt section** (domyślnie włączone).

### Background

Wybiera najlepsze tło do bieżącej sceny spośród wgranych przez ciebie teł. Nie generuje obrazów. Do generowanych teł scen służy agent Illustrator.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: standardowe ustawienia połączenia i kontekstu agenta. Wybiera wyłącznie spośród obrazów dostępnych już w twojej bibliotece teł.

### Character Tracker

Śledzi obecne postacie wraz z ich nastrojem, działaniami, wyglądem, strojem, myślami i statystykami osobnymi dla każdej postaci, na przykład HP. Potrafi też tworzyć portrety nowych postaci, które jeszcze ich nie mają.

Kartę opisującą kilka osób, na przykład kartę scenariusza z obsadą, można śledzić osobno dla każdej osoby. Oznacz każdą osobę w treści karty nagłówkiem `[CHARACTER: Name]` lub polem `Name:`. Każda osoba zachowuje własne imię, nastrój, strój, myśli i portret. Osoby nie korzystają ze wspólnego portretu karty. Stary wpis nazwany tak jak karta pozostaje, dopóki tracker nie zgłosi konkretnej osoby, która go zastąpi. Postacie dodane ręcznie zachowują swoją ręczną tożsamość.

Kiedy postać wraca po opuszczeniu sceny, tracker używa jej ostatnich zapisanych statystyk i pól własnych. Postacie oparte na kartach dostają też skonfigurowane pule i atrybuty RPG. W grupie Roleplay w trybie Merged obecne postacie mogą też ustawiać, które karty postaci są aktywne przy następnej odpowiedzi. Zobacz [Automate active characters](../chats/group-chats.md#automate-active-characters-merged-only).

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: **Add as prompt section** (domyślnie włączone) oraz opcjonalne ustawienie **Auto-generate NPC avatars** z własną listą wyboru połączenia do obrazów. Przełącznik **Include the outfit in portraits** (uwzględnianie stroju na portretach) jest domyślnie włączony. Wyłącz go, żeby portrety powstawały na podstawie samego pola **Wygląd** postaci. **Change outfits and forms from the story** (zmiana strojów i form na podstawie fabuły; domyślnie wyłączone, w sekcji **Wardrobe** (garderoba)) pozwala trackerowi przełączyć postać w czacie na pasujący strój lub formę z garderoby jej karty, gdy fabuła zmienia jej ubranie albo ją przemienia, lub ponownie je zdjąć, tak żeby sprite'y zmieniały się odpowiednio (zobacz [Zmiana strojów przez agenta Character Tracker](../characters/wardrobe.md#let-the-character-tracker-change-outfits)). Ustawienie **Wardrobe instruction** (instrukcja garderoby) jest dodawane po prompcie trackera i można je edytować. Własny agent zwracający wyniki Character Tracker i mogący edytować trackery ma to samo ustawienie. Sekcja **Character fields** (pola postaci) ma przełącznik dla pól **Emoji**, **Mood**, **Look**, **Outfit**, **Thoughts** i **Stats** – wszystkie są domyślnie włączone. Wyłączone pole znika z promptu trackera, kart postaci, kart drużyny w trybie Game mode oraz ze stanu trackera przekazywanego do promptów czatu, agentów i własnych narzędzi, na wszystkich czatach (agent Storyboard nadal odczytuje zapisane wartości). Zapisane wcześniej wartości pozostają i wracają po ponownym włączeniu pola. Nowe portrety postaci NPC powstają na podstawie pola **Look**, więc zostaw je włączone, jeśli używasz opcji **Auto-generate NPC avatars**. Pole **Default custom fields** (domyślne pola własne) przyjmuje po jednej nazwie w wierszu. Postacie dodawane przez tracker od tego momentu dostają te pola własne, a tracker otrzymuje prośbę o ich wypełnienie w tej samej aktualizacji, która je dodaje. Już śledzone postacie zachowują swoje dotychczasowe pola.

### Beholder

Śledzi strój każdej postaci według części ciała, trzymane przedmioty, rany, brakujące części ciała, miejsca wyraźnie oznaczone jako odsłonięte oraz gatunki inne niż człowiek. Najnowsza zweryfikowana migawka pojawia się w szufladzie agenta Beholder w panelu **Chat settings** czatu Roleplay. Marinara wysyła tę migawkę wraz z następnym wywołaniem śledzącym agenta Beholder i kolejną główną odpowiedzią.

- **Faza**: Post-processing.
- **Gdzie działa**: tylko Roleplay.
- **Najważniejsze ustawienia**: dodaj go w **Chat settings → Agents → Tracker agents** (ustawienia czatu, agenci, agenci śledzący), a potem otwórz **Configure Beholder** (konfiguracja agenta Beholder), aby wybrać połączenie, model, prompt, kontekst i limity wyniku. Opcja **Add as prompt section** jest domyślnie włączona.
- **Szablon promptu**: wybierz szablon pasujący do modelu za połączeniem agenta Beholder. Marinara nie potrafi wykryć modelu, więc wybór jest ręczny. Zły wybór nie powoduje awarii, ale daje gorsze wyniki.
  - **SOTA model — one prompt** (model SOTA – jeden prompt, domyślnie): jedno wywołanie obejmuje wszystkie śledzone pola. Użyj silnego modelu ogólnego.
  - **Beholder local model — five passes** (lokalny model Beholder – pięć przebiegów): pięć wąskich wywołań, po jednym na obszar śledzenia, dla specjalnie wytrenowanego ekstraktora [Beholder](https://huggingface.co/GetBeholder/Beholder-GGUF) uruchomionego na twoim komputerze (na przykład `Beholder-Q8_0.gguf` przez koboldcpp lub llama.cpp). Ten model odpowiada na jeden obszar naraz, więc szablon jednego promptu zwraca częściowy stan. Działa offline i bez opłat.
- **Pochodzenie**: adaptacja projektu [GetBeholder/Beholder-ME](https://github.com/GetBeholder/Beholder-ME), objętego wyłącznie licencją AGPL-3.0. Oficjalny pakiet nie ładuje DOM, odpytywania ani środowiska pamięci lokalnej ze starego rozszerzenia.

### Persona Stats

Śledzi paski stanu twojej własnej postaci, na przykład Satiety, Energy i Hygiene, wszelkie dodane przez ciebie paski oraz wiersz stanu. Może też śledzić pule RPG, strój i pola niestandardowe persony. Przydaje się w rozgrywce survivalowej albo w symulacji życia.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: **Add as prompt section** (domyślnie włączone). **Change outfits and forms from the story** (zmiana strojów i form na podstawie fabuły, domyślnie wyłączone w **Wardrobe**) pozwala wybrać pasujący strój lub formę z garderoby persony, gdy w fabule zmienia ona ubranie lub przechodzi przemianę. Działa tak jak Character Tracker dla postaci (zobacz [Garderoba: stroje i przemiany](../characters/wardrobe.md)). W **Persona fields** (pola persony) są przełączniki **Status**, **Status bars** (paski stanu), **RPG pools** (pule RPG), **Outfit** (strój) i **Custom fields** (pola niestandardowe). **Status** i **Status bars** są domyślnie włączone, a pozostałe wyłączone. W przypadku pasków stanu agent odczytuje też z karty persony **Minimum** (minimum), **Bad end** (zły koniec) i **Tracking note** (notatka do śledzenia) każdego paska. **RPG pools** śledzi HP, MP i inne pule ze statystyk Roleplay persony w każdym czacie. Pule zaczynają od wartości z karty persony, a atrybuty pozostają takie, jak ustawiono na karcie. **Outfit** to krótki wiersz opisujący ubranie persony, niezależny od garderoby. Dla **Custom fields** wpisz po jednej nazwie w wierszu w **Custom field names** (nazwy pól niestandardowych). Czat, w którym nie ma pól persony, zaczyna od tych pól i od **Tracker custom fields** (własnych pól trackera) twojej persony, a agent je uzupełnia. Wyłączone pole nie trafia do promptu agenta, trackerów ani stanu trackerów przekazywanego w promptach, w żadnym czacie. Zapisane wartości pozostają i wracają po ponownym włączeniu pola. Zobacz [Kolory postaci i Statystyki Roleplay](../characters/colors-and-stats.md).

### Custom Tracker

Śledzi pola zdefiniowane samodzielnie, na przykład waluty, liczniki albo znaczniki. Przydaje się, gdy wbudowane trackery nie obejmują czegoś, czego wymaga twoja fabuła.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: **Add as prompt section** (domyślnie włączone).

### Inventory Tracker

Śledzi pieniądze, założone wyposażenie i noszone przedmioty w trzech ustrukturyzowanych listach. Powtarzające się nazwy są scalane, a zablokowane wiersze nie zmieniają się przy kolejnych uruchomieniach trackera.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: **Add as prompt section** (domyślnie włączone). W pasku HUD i panelu Tracker panel możesz zmieniać i blokować każdą nazwę oraz liczbę sztuk.

### Quartermaster

Zarządza ekwipunkiem aktywnej persony, miejscami na wyposażenie, liczbą przedmiotów, miejscami ich przechowywania i zapisanymi strojami. Po odpowiedziach czyta fabułę i wprowadza zmiany w przedmiotach. Pływający panel i Tracker panel pozwalają ręcznie edytować ten sam ekwipunek. Grafiki przedmiotów i strojów są opcjonalne.

- **Faza**: Post-processing, z kontekstem ekwipunku przekazywanym do kolejnych odpowiedzi.
- **Gdzie działa**: Roleplay. Śledzi aktywną personę, a nie członków drużyny ani postaci NPC.
- **Dostępność**: wymaga aplikacji Marinara Engine w wersji **2.5.3+**.
- **Konfiguracja**: zainstaluj go i uruchom aplikację ponownie, gdy pojawi się prośba. W każdym czacie Roleplay włącz agentów w **Chat settings → Agents**, dodaj Quartermaster w grupie **Tracker agents** i wybierz połączenie z modelem. Otwórz pływający panel przyciskiem nad panelem Tracker panel.
- **Najważniejsze opcje**: zakładanie i przechowywanie przedmiotów, zapisywanie strojów, przywracanie ekwipunku lub cofanie ostatnich zmian trackera oraz eksport i import konfiguracji czatu. Generowanie obrazów korzysta z własnego połączenia obrazowego. Zanim włączysz makro wyglądu albo zastępowanie awatara, przeczytaj [przewodnik pakietu Quartermaster](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/quartermaster/README.md).

### Relationship Tracker

Utrzymuje edytowalną sieć relacji między kartami postaci w grupowym czacie Roleplay oraz to, jak każda postać postrzega aktywną personę. Relacje są pozytywne, neutralne, negatywne lub skomplikowane. Ręczne blokady chronią twoje edycje przed automatycznymi zmianami.

- **Faza**: Post-processing, z kontekstem relacji przekazywanym do kolejnych odpowiedzi.
- **Gdzie działa**: grupowe czaty Roleplay.
- **Dostępność**: wymaga aplikacji Marinara Engine w wersji **2.4.4+** (poniżej 4.0.0).
- **Konfiguracja**: zainstaluj go i uruchom aplikację ponownie, gdy pojawi się prośba. W każdym czacie Roleplay włącz agentów w **Chat settings → Agents**, dodaj go w grupie **Tracker agents** i wybierz połączenie z modelem. Sieć pojawi się w panelu Tracker panel. Wybierz tam raz **All relationships** (wszystkie relacje) albo **Scene-only relationships** (tylko relacje w scenie), aby zainicjować czat.
- **Najważniejsze opcje**: **All relationships** lub **Scene-only relationships** dla kontekstu promptu, **Update from history** (aktualizuj z historii) do skanowania ostatnich wiadomości, ręczna edycja i blokowanie oraz **Resume automatic updates** (wznów automatyczne aktualizacje). **Context size** (rozmiar kontekstu; domyślnie 5 wiadomości), **Presence lookback** (zakres sprawdzania obecności; domyślnie 15) i liczba wiadomości skanowanych z historii to osobne ustawienia. Zobacz [przewodnik pakietu Relationship Tracker](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/relationship-tracker/README.md).

### Memory Nag

Utrzymuje krótki, edytowalny skarbiec wspomnień dla każdego czatu Roleplay. Skanuje czat partiami, porządkuje wspomnienia według obecnych i dawnych uczestników oraz przenosi rozstrzygnięte wspomnienia na listę Resolved, z której można je przywrócić. Wspomnienie może zachować krótką kwestię dialogową słowo w słowo, gdy liczy się dokładne brzmienie.

Po każdej odpowiedzi Marinara dopasowuje słowa, żeby przekazać trackerowi tylko najistotniejsze aktywne wspomnienia. Tracker ocenia, czy scena wymaga przypomnienia, i może wybierać wyłącznie spośród tych wspomnień. Podczas przywoływania nie może utworzyć nowego wspomnienia.

- **Faza**: Post-processing.
- **Gdzie działa**: tylko Roleplay.
- **Najważniejsze ustawienia**: **Vault scan connection** (domyślnie: połączenie dla agentów), **Messages per batch** (20), **Maximum memories created per character** (10), **Maximum memories considered per character** (5) oraz **Maximum memories injected** (3). Użyj **Create memories** (utworzenie wspomnień) do pierwszego przeskanowania historii, a **Open vault**, aby wyszukiwać, dodawać, edytować, rozstrzygać, przywracać lub usuwać wspomnienia.
- **Umiejscowienie w prompcie**: bez znacznika w presecie wybrane przypomnienia są dodawane do promptu następnej odpowiedzi wewnątrz `<context><memory_nags>…</memory_nags></context>`. Dodaj sekcję Memory Nag Agent, aby umieścić je samodzielnie.
- **Dane**: skarbiec należy do jednego czatu i zostaje po wyłączeniu lub odinstalowaniu pakietu. Usunięcie wspomnienia jest trwałe i zawsze wymaga wcześniejszego potwierdzenia.

### World Maps

Dodaje do fabuły zagnieżdżone miejsca i powiązania przestrzenne. Tworzysz regiony, obszary, pomieszczenia i przejścia, przemieszczasz się między miejscami, a bieżąca lokalizacja jest dodawana do promptu jako kontekst. Tryb Game mode dostaje też widok mapy świata.

- **Integracja**: pakiet funkcji z interfejsem mapy i kontekstem czatu zamiast agenta przypisanego do fazy generowania.
- **Gdzie działa**: Roleplay i Game.
- **Najważniejsze ustawienia**: włącz go dla czatu Roleplay w **Chat settings → Agents** albo wybierz go przy tworzeniu gry i zarządzaj nim w ustawieniach tej gry. Instalacja i usunięcie wymagają ponownego uruchomienia.
- **Pełny przewodnik**: [World Maps: konfiguracja, tworzenie map i podróże](hierarchical-maps.md).

## Agenci różni

Agenci różni wnoszą dodatki: obrazy, muzykę, reakcje publiczności i aktualizacje kart postaci. Ta grupa zawiera też pakiety funkcji, takie jak Calls, Storyboard i 2D and 3D Avatars, oraz gry czatowe w trybie Conversation (od Last Card po Five Letters), które **Agent organizer** wymienia w sekcji **Chat games**.

### Echo Chamber

Symuluje publiczność reagującą na żywo na twoją scenę w pływającym widgecie **Echo** w obszarze czatu. Domyślnie co 30 sekund odsłania jedną nową reakcję. Możesz zmienić ten odstęp w ustawieniach, w zakresie od 1 do 300 sekund.

- **Faza**: Parallel.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: wybierz styl, na przykład **AO3 / Wattpad**, **Twitter / Reddit**, **4chan**, **Constructive**, **Hype squad** albo **Harbingers**. Widget ma przyciski **Re-run Echo Chamber** i **Clear messages**.

### Long-Term Memory

Wyciąga trwałe wspomnienia z wiadomości czatu, podsumowań czatu, zapisów o postaciach i lorebooków do skarbca należącego do pakietu, a potem przed główną odpowiedzią przywołuje pasujący kontekst. Obsługuje przeglądanie skarbca, import źródeł, przegląd oczekujących wersji roboczych oraz umieszczanie kontekstu według znacznika w presecie.

- **Integracja**: pakiet funkcji z kontekstem przed generowaniem i interfejsem zarządzania pamięcią.
- **Gdzie działa**: Conversation, Roleplay i Game.
- **Najważniejsze ustawienia**: limit tokenów przywołania (128-16 384), próg oceny, kontekst ostatnich wiadomości (1-20), styl przywołania, wagi wyszukiwania, dołączanie rozstrzygniętych wspomnień, wstęp do przywołania, ustawienia wyciągania danych, limity źródeł, szablony promptów, wyciąganie słów kluczowych przez AI oraz wyciąganie danych w trybie Game.
- **Dane**: do eksportu lub zastąpienia skarbca, wersji roboczych i ustawień służą **Back up** (utworzenie kopii zapasowej) i **Restore a backup** (przywrócenie kopii) w menu **⋯** skarbca Memory vault. **Delete all data** (usunięcie wszystkich danych) trwale usuwa wspomnienia, wersje robocze, aktywność i indeksy, ale zachowuje ustawienia. Odinstalowanie zachowuje skarbiec na wypadek ponownej instalacji. Instalacja, aktualizacja i usunięcie wymagają ponownego uruchomienia.
- **Zgodność**: silnik od wersji `2.5.3` do wersji sprzed `4.0.0`. Uprawnienia: `agent-runtime`, `chat-read`, `chat-write`, `routes`, `storage`, `ui`.

### Illustrator

Tworzy obrazy i filmy. Pisze prompty wizualne do ważnych momentów i wysyła je do twojej usługi obrazów lub wideo.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay. Tryb Game mode korzysta zamiast tego z przełącznika **Ilustrator gry** w panelu **Ustawienia czatu**, a instalacja agenta Illustrator dodaje też selfie w trybie Conversation.
- **Najważniejsze ustawienia**: **Image run interval** (odstęp między obrazami) i **Video run interval** (odstęp między klipami), ustawiane osobno dla każdego czatu (zobacz [Ustawianie częstotliwości rysowania](../media/illustrator-agent.md#control-how-often-it-draws)). Wśród ustawień są **Prompt model**, **Image style**, **Attach card appearance** i **Send avatar references**. Pełną konfigurację opisuje przewodnik [Agent Illustrator](../media/illustrator-agent.md).

### Lorebook Keeper

Tworzy i aktualizuje wpisy w lorebookach na podstawie ważnych faktów z czatu, więc notatki o świecie rosną w trakcie gry.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay. W trybie Game mode tę samą pracę wykonuje wariant uruchamiany na koniec sesji, **Game session keeper**.
- **Najważniejsze ustawienia**: domyślnie działa raz na 8 wiadomości użytkownika i asystenta. **Target lorebook** decyduje, gdzie trafiają wpisy, i ma opcję automatycznego wyboru. Zaawansowane prompty mogą zwrócić nazwę lorebooka z prawem zapisu albo alias, taki jak `world`, `npc`, `scene` czy `player`. Brakujące cele aliasów są tworzone i wiązane z czatem. Jeśli nie wskazano miejsca docelowego, Lorebook Keeper zapisuje do jednego lorebooka, tak jak wcześniej.

### Combat

Prowadzi walkę: inicjatywę, HP i kolejność tur. Kiedy jest aktywny, nad polem wiadomości pojawia się przycisk **Encounter**.

- **Faza**: Parallel.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: zawiera narzędzie do rzutów kością, które rozstrzyga tury.

### Immersive HTML

Dodaje do ostatniej odpowiedzi elementy wizualne pasujące do świata, na przykład ostylowaną notatkę albo ekran, bez zmiany fabuły.

- **Faza**: Post-processing.
- **Gdzie działa**: tylko Roleplay.
- **Najważniejsze ustawienia**: przełącznik **Hold message until rewrite**.

### Music DJ

Odczytuje nastrój sceny i odtwarza pasującą muzykę. Może korzystać z serwisu Spotify, YouTube albo z lokalnych plików audio.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay i Game. W trybie Conversation postacie puszczają utwory poleceniem **Music** (muzyka).
- **Najważniejsze ustawienia**: ustawienie **Music player** wskazuje dostawcę, a każdy dostawca wymaga własnej konfiguracji. Pełne kroki dla serwisu Spotify, YouTube i muzyki lokalnej opisuje przewodnik [Music DJ](../media/music.md).

### Haptic Feedback

Czyta narrację i w czasie rzeczywistym steruje podłączonymi zabawkami erotycznymi przez program Intiface Central. Program Intiface Central musi już działać z podłączoną zabawką, zanim włączysz tego agenta.

- **Faza**: Post-processing.
- **Gdzie działa**: Conversation, Roleplay i Game.
- **Najważniejsze ustawienia**: wybór **Touch sensitivity** (czułość dotyku) z opcjami **Subtle**, **Standard** i **Intense** oraz pole **Intiface URL**. Czułość kieruje wyborami agenta, ale nie ogranicza dostępnego zakresu intensywności `0.0-1.0`. Pełną konfigurację opisuje przewodnik [Konfiguracja Haptic Feedback](../integrations/haptic-feedback.md).

### CYOA Choices

Dodaje po każdej odpowiedzi klikalne przyciski wyboru w stylu "What will you do?", czyli klimat przygodówki paragrafowej CYOA. Każdy przycisk kryje pełne działanie, które wyślesz jednym kliknięciem.

- **Faza**: Post-processing.
- **Gdzie działa**: Roleplay.
- **Najważniejsze ustawienia**: przycisk **Edit** przepisuje wybory, a **Re-roll** generuje nowe. **Guided** (sterowane losowanie) otwiera okno, w którym wpisujesz, co mają robić nowe wybory, a potem generuje je od nowa zgodnie z tym opisem. Włącz **Add CYOA choices to draft** (dodawanie wyborów CYOA do pola wiadomości zamiast ich wysyłania) w **Settings → General → Input & editing** (ustawienia, ogólne, wprowadzanie i edycja), żeby kliknięte wybory trafiały do pola wiadomości.

### Storyboard

Planuje nieruchome albo animowane storyboardy na podstawie zakończonych wymian w trybie Roleplay i narracji w trybie Game. Oddzielne etapy planowania i formatowanie dopasowane do każdego dostawcy zachowują kolejność wydarzeń, tożsamość postaci i wybrany styl w klatkach kluczowych i filmach.

- **Integracja**: pakiet agenta; tryby Game i Roleplay korzystają z jego szablonów promptów i ustawień przez integrację Storyboard w silniku.
- **Gdzie działa**: Roleplay i Game.
- **Najważniejsze ustawienia**: planery obrazów nieruchomych albo animacji, połączenia do obrazów i wideo, liczba klatek kluczowych, czas trwania, tryb wyświetlania, obsługa odniesień do postaci, szablony odcinka i stylu dla trybu Roleplay oraz szablony ilustracji i wideo dla trybu Game.
- **Zgodność**: silnik od wersji `2.4.2` do wersji sprzed `4.0.0`. Uprawnienia: `agent-runtime`, `chat-read`, `prompt-context`, `storage`, `ui`. Nie wymaga ponownego uruchomienia.
- **Pełny przewodnik**: [Przewodnik po agencie Storyboard](../game/storyboard.md).

### 2D Avatars

Pokazuje postacie i persony jako animowane awatary 2D, które mrugają, mówią i zmieniają minę przy każdej odpowiedzi. Awatar to albo sprite'y w stylu PNGTuber (twoje sprite'y wyrazów twarzy z obrazkami mrugania i mówienia), albo plik awatara mesh (`.mavatar`).

- **Integracja**: pakiet agenta. Awatary rysuje silnik. Podczas czatu pakiet nie wysyła żadnych dodatkowych zapytań do twoich połączeń AI.
- **Gdzie działa**: Roleplay i Game, dla postaci i person.
- **Dostępność**: w **Agent organizer** w każdej instalacji. Wymaga aplikacji Marinara Engine w wersji 2.5.1 lub nowszej.
- **Najważniejsze ustawienia**: każdy awatar konfigurujesz na stronie agenta w panelu **Agents**. Agent zawiera też prompty, które ze sprite'a tworzą obrazki mrugania i mówienia oraz awatar mesh.
- **Zgodność**: silnik od wersji `2.5.1` do wersji sprzed `4.0.0`, Capability API 1.73. Uprawnienia: `agent-runtime`, `chat-read`, `storage`, `ui`. Nie wymaga ponownego uruchomienia.
- **Pełny przewodnik**: [Awatary 2D i 3D](avatars.md).

### 3D Avatars

Pokazuje postacie i persony jako animowane modele 3D, które mrugają, mówią i zmieniają minę przy każdej odpowiedzi. Obsługuje modele VRM (`.vrm`, w wersjach 0.x i 1.0) z opcjonalną animacją spoczynkową (`.vrma`), modele MMD PMX oraz modele GLB i FBX z układem kości, w których kości są dopasowywane po nazwach.

- **Integracja**: pakiet agenta. Awatary rysuje silnik. Podczas czatu pakiet nie wysyła żadnych dodatkowych zapytań do twoich połączeń AI.
- **Gdzie działa**: Roleplay i Game, dla postaci i person.
- **Dostępność**: w **Agent organizer** w każdej instalacji. Wymaga aplikacji Marinara Engine w wersji 2.5.1 lub nowszej.
- **Najważniejsze ustawienia**: każdy awatar konfigurujesz na stronie agenta w panelu **Agents**.
- **Zgodność**: taka sama jak w przypadku 2D Avatars.
- **Pełny przewodnik**: [Awatary 2D i 3D](avatars.md).

### Calls

Dodaje rozmowy audio i wideo na żywo z postaciami w trybie Conversation: rozmowy rozpoczynane przez ciebie, rozmowy przychodzące, transkrypcje samych rozmów, syntezę mowy, wejście z mikrofonu oraz klipy wideo z postaciami.

- **Integracja**: pakiet funkcji trybu Conversation z kontrolkami na pasku narzędzi, na czacie i w panelu **Chat settings**.
- **Gdzie działa**: Conversation.
- **Najważniejsze ustawienia**: otwórz **Chat settings → Agents → Calls**, aby włączyć rozmowy i wybrać zachowanie mowy, mikrofonu, dzwonka i wideo. Zobacz [Rozmowy audio i wideo w trybie Conversation](../conversation/calls.md). Instalacja i usunięcie wymagają ponownego uruchomienia.

### Last Card

Dodaje stół z pilnowaniem zasad do Last Card, gry karcianej w dopasowywanie kolorów i liczb, przeznaczony dla ciebie i postaci w trybie Conversation, z zasadami domowymi i od dwóch do dziesięciu graczy.

- **Integracja**: pakiet gry w trybie Conversation.
- **Gdzie działa**: Conversation.
- **Najważniejsze ustawienia**: uruchom grę z listy gier albo komendą `/lastcard`, a potem wybierz graczy i zasady domowe. Instalacja wymaga ponownego uruchomienia, a usunięcie nie.

### Chess

Dodaje szachownicę do gry we dwoje, ze sprawdzaniem legalności ruchów, wykrywaniem szacha i mata, zbitymi bierkami oraz turami przeciwnika prowadzonymi w roli.

- **Integracja**: pakiet gry w trybie Conversation.
- **Gdzie działa**: Conversation.
- **Najważniejsze ustawienia**: uruchom grę z listy gier albo komendą `/chess`, a potem wybierz przeciwnika i swoją stronę. Instalacja wymaga ponownego uruchomienia, a usunięcie nie.

### Poker

Dodaje stół do gry Texas Hold'em dla dwóch do ośmiu graczy, z ciemnymi, rundami licytacji, pulami pobocznymi, rozstrzygnięciami rozdań i przeciwnikami prowadzonymi w roli.

- **Integracja**: pakiet gry w trybie Conversation.
- **Gdzie działa**: Conversation.
- **Najważniejsze ustawienia**: uruchom grę z listy gier albo komendą `/poker`, a potem wybierz graczy, początkową liczbę żetonów i ciemne. Instalacja wymaga ponownego uruchomienia, a usunięcie nie.

### 8-Ball Pool

Dodaje stół bilardowy do gry we dwoje, z bilami pełnymi i pasiastymi, celowaniem i siłą uderzenia, faulami, bilą w ręce oraz uderzeniami przeciwnika prowadzonymi w roli.

- **Integracja**: pakiet gry w trybie Conversation.
- **Gdzie działa**: Conversation.
- **Najważniejsze ustawienia**: uruchom grę z listy gier albo komendą `/8ball`, a potem wybierz przeciwnika. Instalacja wymaga ponownego uruchomienia, a usunięcie nie.

### Tic-Tac-Toe

Dodaje planszę do gry w kółko i krzyżyk we dwoje, z wybranym lub losowym znakiem, obsługą tur oraz wykrywaniem wygranej i remisu.

- **Integracja**: pakiet gry w trybie Conversation.
- **Gdzie działa**: Conversation.
- **Najważniejsze ustawienia**: uruchom grę z listy gier albo komendą `/tictactoe` (skrót `/ttt`), a potem wybierz przeciwnika i znak. Instalacja wymaga ponownego uruchomienia, a usunięcie nie.

### Rock-Paper-Scissors

Dodaje pojedynek we dwoje, w którym oba wybory pozostają ukryte aż do odsłonięcia.

- **Integracja**: pakiet gry w trybie Conversation.
- **Gdzie działa**: Conversation.
- **Najważniejsze ustawienia**: uruchom grę z listy gier albo komendą `/rps`, a potem wybierz przeciwnika oraz pojedynek w wersji do trzech, pięciu albo siedmiu partii. Instalacja wymaga ponownego uruchomienia, a usunięcie nie.

### Blackjack

Dodaje stół do gry w blackjacka przeciwko kasynu dla postaci w trybie Conversation.

- **Integracja**: pakiet gry w trybie Conversation.
- **Gdzie działa**: Conversation.
- **Najważniejsze ustawienia**: rozpocznij grę komendą `/blackjack` albo po zaproszeniu od postaci i włącz **Blackjack** w **Chat settings → Agents → Commands**, żeby postacie mogły same rozpoczynać grę. Instalacja wymaga ponownego uruchomienia, a usunięcie nie.

### Five Letters

Dodaje codzienny wyścig w zgadywaniu pięcioliterowego słowa z postaciami w trybie Conversation.

- **Integracja**: pakiet gry w trybie Conversation.
- **Gdzie działa**: Conversation.
- **Najważniejsze ustawienia**: rozpocznij dzisiejszą grę komendą `/fiveletters` i włącz **Five Letters** w **Chat settings → Agents → Commands**, żeby postacie mogły same rozpoczynać dzisiejszą grę. Instalacja wymaga ponownego uruchomienia, a usunięcie nie.

## Powiązane przewodniki

- [Agenci: pomocnicy AI](agents-overview.md)
- [Agent Illustrator](../media/illustrator-agent.md)
- [Music DJ](../media/music.md)
- [Konfiguracja Haptic Feedback](../integrations/haptic-feedback.md)
- [Źródła wiedzy](knowledge-sources.md)
- [Narrative Director i Secret plot](../roleplay/narrative-director.md)
- [Rozmowy audio i wideo w trybie Conversation](../conversation/calls.md)
- [Gry stołowe w trybie Conversation](../conversation/table-games.md)
