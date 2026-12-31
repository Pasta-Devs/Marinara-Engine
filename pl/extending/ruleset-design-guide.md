# Przewodnik projektowania zestawu zasad

<a id="ruleset-creators-guide"></a>

Ta strona pomoże ci zaplanować zestaw zasad trybu Game mode dla własnego systemu stołowego, zanim otworzysz strony referencyjne. Wyjaśnia, jak części zestawu zasad łączą się ze sobą, które decyzje mają największe znaczenie i czego nauczyła nas konwersja 16 bardzo różnych systemów. Jak zacząć, wypróbować i udostępnić plik zestawu zasad oraz w jakiej kolejności czytać dokumentację, dowiesz się z przewodnika [Pisanie zestawów zasad Game mode](writing-rulesets.md). Każda sekcja poniżej zawiera link do strony, którą podsumowuje.

Engine wykonuje każdy test, stosuje każdą zmianę arkusza i może prowadzić całe walki według twoich zasad. Projektowanie polega na uzupełnianiu mechanik, które Engine już zna. Jeśli twój system potrzebuje czegoś, czego brakuje w aplikacji Marinara Engine, [otwórz zgłoszenie](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) w jej repozytorium i opisz, czego wymagają twoje zasady.

Liczba w nawiasach po kluczu, taka jak (1.135), wskazuje wersję podrzędną Capability API, w której go dodano. Pakiet korzystający z klucza deklaruje tę wersję podrzędną lub nowszą. Jeśli liczby nie podano, znajdziesz ją na podlinkowanej stronie referencyjnej (zobacz [Wersjonowanie, testowanie i publikowanie](#versioning-testing-and-publishing)).

Łatwo pomylić dwa pojęcia:

- **Turn-based**, **Tactical**, **Choose Your Action** i **Narrated** to _rodzaje walki_ (`combat.styles` w pliku zestawu zasad, gdzie Turn-based ma identyfikator `classic`). Rodzaj walki określa, jak rozgrywa się starcie: z menu, na planszy, jako kilka ważnych decyzji albo w fabule. Choose Your Action wymaga zestawu zasad z blokiem `cya` albo własnych klas MRPG aplikacji Marinara. Sekcja [Wybierz rodzaje walki dla swojego zestawu zasad](#choose-the-combat-types-for-your-ruleset) wyjaśnia wszystkie cztery.
- **Własne zasady aplikacji Marinara** są używane przez grę, która nie ma zestawu zasad. Zestaw zasad je zastępuje.

## Budowa zestawu zasad

Zestaw zasad to jeden plik JSON, sprawdzany w całości przy imporcie. Większe zestawy zasad rozdzielają katalogi i tłumaczenia w pliku pakietu. Przewodnik [Pisanie zestawów zasad Game mode](writing-rulesets.md) zawiera wszystko, czego potrzebujesz na początek:

- [przykładowe pliki](writing-rulesets.md#start-a-ruleset) do skopiowania i linię `$schema`, która zapewnia w edytorze autouzupełnianie i wykrywanie literówek
- [Części pliku](writing-rulesets.md#parts-of-the-file): wszystkie klucze najwyższego poziomu, limit rozmiaru i zasady dotyczące identyfikatorów
- [plik pakietu](writing-rulesets.md#as-a-package-file) i miejsca przechowywania poszczególnych rodzajów udostępnianych zestawów zasad

Dwie zasady wpływają na projekt od samego początku. Po publikacji nie zmieniaj identyfikatorów, ponieważ wskazują na nie zapisane postacie, inne zestawy zasad korzystające z twoich katalogów i nakładki Experience. Wszystko, co trafia do modelu (nazwy, etykiety, tekst mistrza gry), mieści się w jednej linii, bez nawiasów kwadratowych i bez `{{` lub `}}`.

<a id="checks-dice-and-the-sheet"></a>

## Testy, kości i arkusz

Twoją pierwszą i najważniejszą decyzją jest `resolution.kind`, ponieważ wszystko inne jest interpretowane przez jego pryzmat. Mistrz gry wskazuje tylko umiejętność i trudność. Engine rzuca kośćmi, wykonuje obliczenia na podstawie arkusza i przekazuje modelowi wynik, więc nigdy nie pisz tekstu mistrza gry, który każe modelowi liczyć.

| Rodzaj | Jak wykonuje rzut | Do jakich systemów pasuje |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `dice-sum` | Rzuć kośćmi, dodaj liczby z arkusza i osiągnij lub przekrocz trudność. Obsługuje niestandardowe ścianki, otwarte łańcuchy rzutów i eksplodujące kości | Systemy d20, 2d6 plus cecha, Fate (4dF jako ścianki −1/0/+1), Rolemaster |
| `dice-pool` | Rzuć liczbą kości wynikającą z arkusza i policz te, które osiągnęły próg. Próg może pochodzić z arkusza, być ustalany dla każdego testu i wymagać wyniku powyżej lub poniżej | World of Darkness, Exalted, systemy podobne do Shadowrun, Lasers & Feelings |
| `dice-highest` | Rzuć pulą i odczytaj najwyższą kość albo dodaj kilka najwyższych. Obsługuje regułę dla zera kości i drugi, "ciemny" zestaw | Blades in the Dark i inne gry Forged in the Dark, Trophy Dark |
| `roll-against` | Wyrzuć wynik równy liczbie z arkusza lub niższy (albo wyższy) | Call of Cthulhu, GURPS, BRP, klasyczne systemy X-in-6 |
| `symbol-pool` | Zbuduj i ulepsz kości narracyjne, anuluj przeciwstawne symbole | Genesys i podobne |

Następnie dodaj to, czego potrzebuje twój system. Wszystko opisują [Testy zestawu zasad](ruleset-checks.md):

- **Przedziały wyników** (`resolution.outcomes`, 1.135): od dwóch do ośmiu nazwanych wyników według marginesu, sumy lub (w teście `roll-against`, w którym wynik nie może przekroczyć celu) części wartości celu, takich jak stopnie sukcesu, "sukces za cenę" albo trudne i ekstremalne sukcesy. Każdy przedział może zawierać linię mówiącą mistrzowi gry, co oznacza przy stole. To była funkcja najczęściej potrzebna w konwertowanych przez nas systemach.
- **Testy rzucane na własny sposób** (`resolution.overrides`, 1.140): kilka umiejętności korzystających z innych kości, np. umiejętności złodzieja na d100 i Open Doors na d6 w systemie d20.
- **Wydawanie zasobów, aby zmienić rzut** (`resolution.spend`) i darmowe przerzuty (`resolution.reroll`): siła woli za sukces, Luck, punkty bohatera. `perCheck` ogranicza to, co można kupić dla jednego rzutu, więc pełna pula nie pozwala kupić pewnego wyniku.
- **Talizman zmieniający rzut**: umieść `mechanics.check` we wpisie katalogu wybranym przez postać, opłacanym własnym kosztem tego wpisu.

**Czego test jeszcze nie potrafi.** Przeciwstawnych pul (porównujących dwa rzuty) i pul sumowanych z dziką kością, jak w OpenD6. Jak poprosić o nowy rodzaj rozstrzygania, dowiesz się z sekcji [Co zestaw zasad potrafi, a czego nie](writing-rulesets.md#what-a-ruleset-can-and-cannot-do).

**Arkusz** ([Arkusze zestawu zasad](ruleset-sheets.md)) zawiera atrybuty, umiejętności, pola, listy i wartości pochodne, a także bieżący stan zmieniany przez Engine podczas gry:

- **Pule**, takie jak punkty życia, siła woli, cząstki esencji czy komórki zaklęć, wydawane i odnawiane przez komendy arkusza i odpoczynki.
- **Tory**, takie jak stres, Ruin czy XP, z wyzwalaczami uruchamianymi po ich zapełnieniu.
- **Tory ran**, dla zdrowia przedstawianego jako nazwane poziomy lub numerowane pola zamiast liczby, z karami do rzutów.
- **Stany bieżące**, takie jak forma, postawa lub anima, które mogą zmieniać rzuty, dopóki są aktywne.
- **Arkusz drużyny i zegary**: załoga, statek lub wspólne punkty fabuły oraz zegary postępu (domyślnie 4, 6 lub 8 segmentów, dowolny rozmiar od 2 do 12).

Mistrz gry zmienia arkusz przez komendy arkusza, których Engine uczy go automatycznie z użyciem twoich identyfikatorów, więc nie wyjaśniaj ich w `gm.sheetGuidance`. Trwały rozwój (XP, nowe kropki, awanse poziomów) korzysta z komend arkusza dotyczących katalogów; zobacz [Katalogi zestawu zasad](ruleset-catalogs.md).

**Tworzenie postaci.** [Kreator postaci zestawu zasad](ruleset-character-builder.md) prowadzi gracza przez zdefiniowane przez ciebie kroki: pochodzenie i klasę, wyniki (rzucane, kupowane lub przypisywane), biegłości, zaklęcia, sprzęt i początkowe monety, ze sprawdzaniem zgodności z zasadami i tworzeniem wspólnej drużyny. Katalogi mogą korzystać z katalogu innego zainstalowanego zestawu zasad przez `from` (1.220), więc wariant 5e może ponownie wykorzystać stworzenia i zaklęcia SRD zamiast je kopiować.

**Tekst mistrza gry.** `gm.checkGuidance` i `gm.sheetGuidance` (po 1,500 znaków) są wysyłane w każdej turze, więc pisz zwięźle. `gm.worldGuidance` jest odczytywane raz, przy tworzeniu świata ("bez prochu strzelniczego", "magia jest rzadka"). `gmReference` mieści do 16,000 znaków pełniejszego opisu zasad w stałym prompcie systemowym. `gm.sheetSummary` wybiera to, co model widzi dla każdej postaci, a wszystko to kosztuje tokeny w każdej turze. Całość napisz własnymi słowami, nigdy nie kopiuj tekstu podręcznika.

<a id="combat"></a>

## Walka

Najpierw podejmij dwie decyzje: jakie rodzaje walki oferuje twój zestaw zasad i jak szczegółowo jego reguły określają przebieg walki.

<a id="choose-the-combat-types-for-your-ruleset"></a>
### Wybierz rodzaje walki dla swojego zestawu zasad

Gra z twoim zestawem zasad korzysta z jednego z czterech rodzajów walki. Gracz wybiera go przy tworzeniu gry, a ty decydujesz, spośród których może wybierać. Przeczytaj tę sekcję, zanim napiszesz `combat.styles`, albo przekaż ją agentowi, który pisze dla ciebie zestaw zasad.

| Rodzaj walki | Co robi gracz | Kto stosuje twoje zasady | Wymagany blok | Identyfikator |
| --- | --- | --- | --- | --- |
| **Turn-based** | Wybiera akcje z menu w kolejności tur, bez planszy | Aplikacja, na podstawie bloku `combat` | `combat` | `classic` |
| **Tactical** | Przesuwa walczących na planszy z kwadratów lub heksów i wybiera akcje | Aplikacja, na podstawie bloku `combat` | `combat` z `distance` oraz ruch w arkuszu lub u stworzeń | `tactical` |
| **Choose Your Action** | Wybiera jedną akcję z rzeczywistymi konsekwencjami, na którą cel może odpowiedzieć | Aplikacja, na podstawie bloku `cya` | `cya` | `cya` |
| **Narrated** | Pisze, co robi jego postać, w zwykłym czacie | Mistrz gry z pomocą arkusza, twoich testów i kości aplikacji | Brak | `narrated` |

**Turn-based** rozstrzyga każdy atak, rzut obronny, koszt i stan na podstawie twoich wartości, ale nie śledzi pozycji postaci.

- **Wybierz ten rodzaj, gdy** walki mają tury lub rundy, ataki i obronę rozstrzygają rzuty, postacie wydają zasoby, żeby zrobić więcej, a odległość to przybliżone pojęcie, takie jak "blisko" lub "daleko". Pasuje też do zasad, w których wszyscy deklarują akcję, zanim ktokolwiek zacznie działać, oraz do zasad z nazwanymi zasięgami zamiast mierzonych odległości.
- **Pomiń go, gdy** ważne zdolności zależą od dokładnych pozycji. Obszary, zasięg, flankowanie i ruch nie mają wpływu bez planszy.

**Tactical** dodaje planszę do tych samych zasad. Aplikacja mierzy ruch, zasięg, osłonę, obszary i to, kto stoi obok kogo.

- **Wybierz ten rodzaj, gdy** twoje zasady mierzą odległości w stopach, metrach, kwadratach lub heksach, a wiele zdolności pozwala odpychać, otaczać, blokować, kryć się za osłoną lub atakować obszar.
- **Pomiń go, gdy** twoje zasady nigdy nie określają, jak daleko ktoś może się poruszyć, albo walka powinna skończyć się po kilku rzutach. Plansza wydłuża krótką walkę, a zdolność niezależna od pozycji nie daje graczowi nic do zrobienia na planszy.

**Choose Your Action** traktuje walkę jako krótką serię ważnych decyzji. Gracz wybiera akcję i cel, widzi szanse oraz koszt, a cel może wykonać unik, kontratak lub schować się za osłoną. Jeden rzut może rozstrzygnąć wiele i może też coś kosztować zwycięzcę.

- **Wybierz ten rodzaj, gdy** jeden rzut obejmuje całą wymianę ciosów, zranienie oznacza raczej zaznaczone pola, konsekwencje lub stany niż długi pasek zdrowia, gracze mogą ustąpić, ryzykować lub zapłacić za zmianę wyniku, albo wrogowie są zagrożeniami do pokonania i mogą w ogóle nie mieć zdrowia. Pasuje do horroru, śledztw i dramatów.
- **Pomiń go, gdy** twoje walki opierają się na długich listach ataków, zaklęć i zasobów na turę. Turn-based lepiej je przedstawia.

**Narrated** nie ma ekranu bitwy. Gracz pisze, a mistrz gry opowiada przebieg walki w fabule. Jeśli twój zestaw zasad ma blok `combat` i bestiariusz, aplikacja nadal wykonuje rzuty ataków drużyny na podstawie jej arkuszy, wybiera działania każdego wroga, zapisuje rany i koszty w arkuszach oraz zlicza zdrowie wrogów.

- **Wybierz ten rodzaj, gdy** walki są rzadkie, szybkie lub stanowią część sceny, a postać robi jedną lub dwie jasno określone rzeczy w rundzie. Pasuje też do zestawu zasad bez własnych reguł walki. Oferuj go również obok innego rodzaju, ponieważ niektórzy gracze chcą fabuły bez ekranu bitwy.
- **Pomiń go, gdy** tura składa się z kilku małych akcji, postacie często reagują poza swoją turą, rzut często zapewnia niewielką premię lub karę do następnego rzutu kogoś innego albo odległość decyduje o dostępnych możliwościach. Mistrz gry opowiada jedną scenę w każdej odpowiedzi, więc drobne kroki, reakcje i krótkotrwałe premie giną, a do mierzenia odległości nie ma planszy.

**Szybki test.** Przejdź po kolei przez te pytania. Pierwsze "tak" wskazuje główny rodzaj walki:

1. Czy większość zdolności traci sens bez mapy? Użyj Tactical.
2. Czy w turze jest kilka rzeczy do wykorzystania, takich jak akcje, punkty lub zaklęcia? Użyj Turn-based i dodaj Tactical, jeśli twoje zasady mierzą też odległości.
3. Czy jeden rzut rozstrzyga całą wymianę ciosów, z kosztem lub konsekwencją? Użyj Choose Your Action.
4. Czy twój zestaw zasad nie ma reguł walki? Użyj Narrated.

Następnie dodaj każdy inny rodzaj walki, w którym da się rzetelnie stosować twoje zasady. Ogranicz zestaw do jednego rodzaju tylko wtedy, gdy pozostałe łamałyby lub ukrywały jego reguły, ponieważ każdy pominięty rodzaj to jeden sposób mniej, w jaki gracze mogą korzystać z twojego zestawu zasad.

**Zapisz ograniczenie.** Dodaj identyfikatory jako `styles` do istniejącego bloku `combat`. Blok nadal wymaga pozostałych kluczy, takich jak `kind`, `health` i `defense`. Na przykład zestaw zasad do walk bez planszy dodaje:

```json
"styles": ["classic", "narrated"]
```

- Bez `styles` zestaw zasad z blokiem `combat` oferuje Turn-based, Tactical i Narrated, a także Choose Your Action, jeśli ma również blok `cya`. Gra Tactical nie ma planszy, jeśli `combat` nie zawiera `distance`.
- Zestaw zasad z blokiem `cya` bez bloku `combat` oferuje Choose Your Action i Narrated. Nie potrzebuje listy.
- Zestaw zasad z oboma blokami zawsze oferuje Choose Your Action, nawet jeśli `styles` go pomija. Aby go pominąć, usuń blok `cya`.

Sekcja [Które style może wykorzystywać gra](ruleset-combat.md#positions-a-fight-on-a-board) opisuje dokładne zasady, w tym los gier zapisanych z rodzajem walki, który pomijasz. Klucze bloku `cya` wymienia sekcja [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights). Aby sprawdzić wybór, rozegraj tę samą walkę w każdym wymienionym rodzaju. Jeśli gracz często nie ma nic pożytecznego do wyboru albo mistrz gry musi poprawiać wynik, pomiń ten rodzaj.

<a id="choose-how-deep-your-rules-go"></a>
### Wybierz poziom szczegółowości swoich zasad

Zestaw zasad uczestniczy w walkach na jednym z czterech poziomów. Możesz zacząć od najprostszego i później go pogłębiać. Wybierz go zależnie od tego, w jakim stopniu walka określa tożsamość twojego systemu.

| Poziom | Co piszesz | Co dzieje się podczas walki | Do czego pasuje |
| -------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Brak | Bez bloku `battle`, `combat` ani `cya` | Własna walka Turn-based lub Tactical aplikacji Marinara samodzielnie tworzy walczących. Arkusz pozostaje nietknięty | Systemy narracyjne, w których walki są fikcją |
| Udostępnienie arkusza | Blok `battle`: pula zdrowia, opcjonalna pula energii, komórki zaklęć, do 8 list umiejętności | Obliczenia i kości aplikacji Marinara, ale każdy pasek zdrowia jest początkowo wypełniony w takim samym stopniu jak zdrowie w arkuszu, a wynik jest zapisywany z powrotem | Proste systemy, w których konsekwencje mają pozostać |
| Własne zasady | Blok `combat` | Twoje kości rozstrzygają każdy atak, rzut obronny i test przeciwstawny. Przeciwnicy pochodzą z twojego bestiariusza lub skali zagrożenia, a każdy koszt jest od razu zapisywany w arkuszu | Rozbudowane systemy taktyczne (5e, Pathfinder, Storyteller, Genesys) |
| Kilka ważnych rzutów | Blok `cya` | Jedna akcja naraz, odpowiedź celu i rozstrzygnięcie przez twoje kości. Obrażenia mogą oznaczać zdrowie, pola, konsekwencje lub etapy zagrożenia | Horror, śledztwa i dramaty |

**Blok `combat`** konfiguruje jeden z trzech rodzajów wbudowanych w Engine: `attack-vs-defense` (kości przeciw wartości obrony), `dice-pool` (twoje pule, zliczanie sukcesów) lub `symbol-pool` (kości narracyjne z wydawaniem zasobów, 1.382). Podstawy to `health` (zmniejszana pula, zaznaczany tor ran lub zwykły zapełniający się tor, 1.383), `defense`, `initiative`, `attackRoll` (tylko dla `attack-vs-defense`; pozostałe dwa go odrzucają), ekonomia akcji `economy` oraz listy, które stają się `attacks` i `abilities`. Mały blok może mieć około 25 linii; skrócony blok Ember Roads w przewodniku [Walka według zestawu zasad](ruleset-combat.md#combat-a-fight-your-own-rules-resolve) to dobry szablon.

Poza podstawami dodaj to, czego potrzebuje twój system:

- **Stany**, z efektami z zamkniętej listy, takimi jak zmiany obrony, rzutów ataku, rzutów obronnych, testów przeciwstawnych, szybkości, maksymalnego zdrowia oraz obrażeń zadawanych i otrzymywanych.
- **Rzuty obronne**, koncentracja, zasady umierania i reakcje uruchamiane w **oknach** (wpis może czekać na `used`, `aimed`, `attacked`, `hit`, `harmed`, `caught`, `falls` lub `turn-start`).
- **Testy przeciwstawne** do chwytania, odpychania i uwalniania się.
- **Stworzenia**: katalog bestiariusza odczytywany przez walkę, z blokami statystyk, akcjami, zmysłami i rzucaniem zaklęć. **Skala zagrożenia** pozwala mistrzowi gry wymyślić przeciwnika na jedną walkę, a `combat.threat.budget` (1.803) tworzy starcia według budżetu doświadczenia dla danego poziomu trudności.
- **Mechanika wpisów** we wpisach katalogu: kształty obszarów, trwałe strefy, ściany, przywołania, leczenie dolegliwości i zmysły. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).

**Turn-based lub Tactical.** Twoje walki otrzymują planszę tylko wtedy, gdy `combat` deklaruje `distance` (`label`, `perCell`), a arkusz lub stworzenia określają ruch. Bez nich gra Tactical nadal korzysta z twoich zasad, ale bez planszy (walka toczy się w wyobraźni). Jeśli twoje zasady zależą od pozycji (obszary, zasięg, flankowanie), ustaw `"styles": ["tactical"]` (1.379), aby każda gra z twoim zestawem zasad miała planszę.

**Grafika stworzeń** jest oddzielona od zasad: [pakiet stworzeń](writing-creature-packs.md) (`.creatures.json`, najłatwiej utworzyć go w edytorze Pixelforge) przedstawia twój bestiariusz na planszy Tactical przez dopasowanie identyfikatorów stworzeń. Wszystko bez grafiki zachowuje znacznik.

**Znane ograniczenia** wymienia sekcja [Jeszcze nie](ruleset-combat.md#not-yet). Ograniczenia najczęściej napotykane podczas konwersji dotyczyły przeciwstawnych rzutów obrony (Dodge i Fight Back, Parry i Block), miejsc trafień, inicjatywy stron i reakcji na reakcje. Mistrz gry opisuje je w narracji towarzyszącej walce prowadzonej przez Engine.

## AI walki: umysły, temperamenty i kto prowadzi przeciwników

Engine prowadzi każdego przeciwnika i towarzysza AI, którego nie kontroluje nikt inny, bez wywołania modelu w każdej turze. Jest niezależny od zestawu zasad: testowaliśmy go na konwersjach Storyteller, Exalted, systemów klasycznych, Call of Cthulhu, GURPS i Genesys, a także 5e. Działa bez żadnego z poniższych kluczy; sprawiają one, że każde stworzenie walczy na swój sposób. Wszystkie opisuje [Mechanika wpisów zestawu zasad](ruleset-mechanics.md), a projekt przedstawia strona [AI walki w trybie Game mode](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-combat-ai.md).

| Klucz | Czym steruje | API |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `mind` stworzenia lub poziomy `combat.minds` wyznaczane przez atrybut | Jak rozważnie walczy: `mindless`, `instinct`, `cunning`, `tactical`, `genius`. Bestie domyślnie kierują się instynktem, a konstrukty i śluzy są bezmyślne | 1.761 |
| `behavior.temperament` | Jak walczy: reckless, cautious, opportunistic, protective, supportive, disciplined, cowardly, patient, methodical, coordinated | 1.763 |
| Temperamenty przypisywane tylko przez fabułę | `fanatical` (nigdy się nie załamuje), `arrogant` (powstrzymuje się, wzbija się w powietrze, gdy jest legendarny i przegrywa), `territorial`, `cruel`, `honourable` (oferuje drużynie **Surrender** (poddanie się)), `hungry` (odciąga ofiarę). Nigdy nie są przydzielane losowo | Od 1.778 do 1.784 |
| `behavior.role` | bruiser, bulwark, skirmisher, marksman, spellcaster, supporter, controller, `solo` (1.776). Gdy nie podano, jest przydzielana na podstawie zdolności | 1.763 |
| `behavior.targets`, `opens`, `pack`, `ambush` | Priorytety celów, ruch otwierający, taktyka stada, oczekiwanie w ukryciu | 1.763 |
| `behavior.shifts` | Temperament, który zmienia się po spadku zdrowia poniżej połowy, upadku sojusznika, upadku przywódcy lub osaczeniu | 1.779 |
| `combat.morale` | Kiedy i jak wrogowie wykonują testy morale (2d6 poniżej wyniku lub rzut obronny) i kto się poddaje | 1.762, 1.775 |
| `gm.opposition: "game-master"` | Mistrz gry prowadzi każdego przeciwnika, wybierając spośród dozwolonych opcji Engine, a Engine działa zastępczo | 1.774 |

`behavior` może znajdować się w całym bloku `combat`, w typie stworzenia lub w pojedynczym bloku statystyk, przy czym każde zastępuje poprzednie. Przykłady z SRD: wilk `{"targets": ["wounded"], "pack": true}`, goblin `{"temperament": "cowardly", "targets": ["weakest"]}`, ghul `{"ambush": true}`.

**Do walk na planszy AI potrzebuje** `combat.distance`, ruchu (`combat.economy.movement` lub `speed` stworzenia), `range` przy atakach dystansowych i wierszach broni oraz `area` przy wszystkim, co uderza w strefę. Bez zasięgu pistolet działa tylko na wyciągnięcie ręki. Bez obszarów AI nigdy się nie rozprasza.

**Systemy narracyjne.** Domyślnie Engine prowadzi zwykłych wrogów, a mistrz gry prowadzi bossów. W systemie, w którym przeciwników opisuje fikcja, a nie obrażenia (Fate, Blades, Trophy, Lasers & Feelings), `gm.opposition: "game-master"` pozwala modelowi prowadzić każdego przeciwnika zgodnie z jego charakterem. Działa to tylko w grze skonfigurowanej z włączonym **GM directs bosses** (mistrz gry kieruje bossami), co jest ustawieniem domyślnym, ponieważ jest to zgoda gracza na wywołania modelu podczas walk.

**Bez bloku walki** twoje gry nadal otrzymują morale w walkach Turn-based i Tactical: każdy wróg niebędący bossem ani bezmyślnym stworzeniem otrzymuje wynik od 2 do 12 na podstawie umysłu i temperamentu, a inteligentni wrogowie mogą się poddać. Osoba tworząca starcie może oznaczyć `leader` danej strony.

**Temperament drużyny.** Każdy członek drużyny otrzymuje temperament na podstawie pola **Description** (opis) na początku gry i zmienia się on tylko z powodów fabularnych podczas przeglądu na koniec sesji. Towarzysze AI walczą zgodnie z nim. Zestaw zasad go nie ustala, ale twój tekst mistrza gry może się do niego odwoływać.

<a id="layers-overlays-and-migrations"></a>
## Warstwy, nakładki i migracje

Trzy mechanizmy zmieniają zestaw zasad bez tworzenia jego osobnej odmiany. Użyj warstwy dla wariantu wybieranego przez gracza, nakładki dla treści należących do jednej przygody, a migracji, gdy zmieniasz strukturę arkusza.

**Warstwy** (`layers`, do 12) to przełączniki w kreatorze **New game** (nowa gra), ustalane na cały czas trwania danej gry. Warstwa może tylko zawężać lub zastępować to, co ma twój zestaw zasad, albo dodawać tekst, nigdy dodawać zasad:

- dopisywać wskazówki mistrza gry (`gm.guidance`, `gm.worldGuidance`; 4,000 znaków na warstwę);
- usuwać wartości z pola wyliczeniowego, zastępować drabinę trudności lub ukrywać wpisy katalogu przez zadeklarowany filtr;
- usuwać monety (1.64), usuwać sprzedawców na targach, oznaczać przedmioty jako niesprzedawane lub zamieniać tabele łupów (1.813);
- deklarować `conflicts` z innymi warstwami.

Warstwa nie może dodać pola, wartości, umiejętności, puli, odpoczynku, sprzedawcy ani tabeli łupów, zmienić rodzaju rozstrzygania ani dotknąć liczb walki. Postacie zachowują wszystko, co usuwa warstwa. Warstwa **Low magic** (mało magii) z SRD to dobry wzór: zaklęcia ograniczone do 5. poziomu, magiczne przedmioty rzadko się znajduje i nigdy nie są sprzedawane w sklepach, stworzenia związane z potężną magią nie trafiają do losowych starć, a wskazówki świata proszą mistrza gry o wyjaśnienie, dlaczego magia jest rzadka. Inni autorzy mogą ją kopiować. Warstwy pisane dla cudzego zestawu zasad nie są jeszcze obsługiwane.

**Nakładki** (1.355) pozwalają pakietowi map Experience dodawać do twojego zestawu zasad stworzenia, stany, stany arkusza, przedmioty i tory (1.367), dopóki to Experience jest aktywne. Potwory i łupy charakterystyczne dla przygody trzymaj w nakładce, a nie w bazowym zestawie zasad. Nakładka, która ponownie wykorzystuje jeden z twoich identyfikatorów lub nie pasuje, jest odrzucana w całości, co stanowi kolejny powód, aby utrzymywać stałe identyfikatory. Dokumentacja: [nakładki zestawu zasad](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/optional-agent-packages.md#capability-api-1355-ruleset-overlays).

**Migracje** (`sheet.migrations`, 1.77) określają, jak przenosić zapisane postacie, gdy zmieniasz nazwę pola, rozdzielasz jeden poziom na poziomy poszczególnych klas lub rozdzielasz pulę. Dodawanie elementów nie wymaga migracji; zwiększ `sheet.version`, gdy zmienia się struktura arkusza. Dokumentacja: [Warstwy, tłumaczenia i migracje zestawu zasad](ruleset-layers-and-translations.md).

## Tłumaczenia

Napisz zestaw zasad po angielsku, a każdy inny język udostępnij jako osobny plik tłumaczenia (1.811). Tłumaczenia służą tylko do wyświetlania: zasady, komendy arkusza i wszystko, co przekazuje się mistrzowi gry, pozostają po angielsku, więc tłumaczenie nigdy nie może zepsuć gry.

Kluczem tłumaczenia jest angielski tekst, słowo w słowo:

```json
{
  "_meta": { "locale": "ru", "direction": "ltr" },
  "package": { "name": "5e (SRD 5.1)" },
  "ruleset": { "Prone": "Лежащий", "Fire Bolt": "Огненный снаряд", "Goblin": "Гоблин" }
}
```

- Kody języków odpowiadają kodom Engine (`ru`, `pt-BR`, `zh-Hans`). Brakujący lub pusty tekst jest wyświetlany po angielsku, a `pt-BR` najpierw korzysta zastępczo z `pt`.
- **We wspólnym pliku pakietu** umieść je w `locales/<language>.json`, do 40 plików po 8 MB każdy. Import zachowuje tylko bieżący język Engine; aby go zmienić, zmień język i zaimportuj ponownie.
- **W oficjalnym katalogu** każdy język to osobny pakiet, `<id>-<version>.<language>.json`, wymieniony w `locales` wpisu katalogu wraz z adresem URL, sha256, rozmiarem oraz przetłumaczoną nazwą i opisem w katalogu. Engine pobiera tylko pakiet dla bieżącego języka i wymienia go po zmianie języka. Umieszczenie wszystkich 11 języków SRD w jednym pliku zwiększyło rozmiar pobierania z 7 MB do 34 MB, dlatego pakiety są oddzielne.
- Poprawione tłumaczenie nie wymaga nowego `version`.

Pakiet SRD udostępnia w ten sposób 11 języków i jest wzorem do kopiowania. Dokumentacja: [Tłumaczenia](ruleset-layers-and-translations.md#translations).

## Pakiet 5e (SRD 5.1): pełnowymiarowy przykład

[Pakiet ruleset-5e-2014](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014) w repozytorium Marinara-Agents korzysta z niemal każdej funkcji opisanej na tej stronie, więc zajrzyj tam, gdy chcesz zobaczyć klucz w rzeczywistym użyciu. Co warto skopiować:

- **Układ**: `ruleset.json` oraz po jednym pliku na katalog w `catalogs/` (stworzenia, zaklęcia, magiczne przedmioty i inne), budowane w pakiet `.ruleset.json`. Jego README i MODELING.md wyjaśniają, jak zamodelowano każdą zasadę.
- **Licencjonowanie**: uznanie autorstwa CC BY 4.0 w `license`, linia informująca o braku powiązań i brak nazw produktów chronionych znakami towarowymi w całym pakiecie.
- **Pełna walka**: blok d20 `attack-vs-defense` z budżetami akcji, akcji dodatkowej i reakcji, koncentracją, reakcjami takimi jak Shield i Counterspell, planszą, pełnym bestiariuszem z umysłami i temperamentami oraz budżetem starcia.
- **Kreator**: rasa, klasa, rzucane lub kupowane wyniki, biegłości, zaklęcia i początkowy sprzęt.
- **Warstwa** (Low magic) i **11 tłumaczeń** jako pakiety pobierane na żądanie.
- **Stałe identyfikatory**: inne zestawy zasad korzystają z jego stworzeń i zaklęć, więc jego identyfikatory nigdy się nie zmieniają.
- **Testy regresyjne** uruchamiane jako osobne zadanie CI przy każdej zmianie.

Jeśli twój system jest wariantem d20, rozważ korzystanie z jego katalogów przez `from` (1.220) zamiast ich kopiowania.

## Projektowanie podobnych systemów: czego nauczyły nas konwersje

Przekonwertowaliśmy do tego formatu 16 systemów ze zbioru społeczności, od gier fabularnych o prostych zasadach po Rolemaster. Najważniejsza lekcja: zestaw zasad jest tutaj egzekwowany, a nie sugerowany. Engine wykonuje każdy test i stosuje każdą zmianę arkusza, więc wszystko, co pozostawisz na zasadzie "mistrz gry się tym zajmie", rzeczywiście nie jest obsługiwane. Wcześnie zdecyduj, za co odpowiada Engine, a co mistrz gry opisuje w narracji.

| Rodzina systemów | Przykłady | Rozstrzyganie | Klucze, które umożliwiły konwersję | Pozostawione mistrzowi gry |
| ------------------ | ----------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Rozbudowane systemy d20 i d% | 5e, Pathfinder 2e, Rolemaster | `dice-sum` | Przedziały wyników dla stopni sukcesu; `openEnded` i `unmodified` dla Rolemaster; `gmReference` dla dużych tabel | Niełączące się typy premii w Pathfinder; tabele trafień krytycznych Rolemaster wykraczające poza przedziały |
| Klasyczne | OSE | `dice-sum` | `resolution.overrides` dla umiejętności złodzieja (d100) i X-in-6 (d6); morale 2d6 | Inicjatywa stron (rozgrywana jako indywidualna) |
| Rzut poniżej progu | Call of Cthulhu 7e, GURPS Lite | `roll-against` | `against`, kości premii i kary `tens`, ścianki krytyczne, przedziały trudne i ekstremalne | Przeciwstawne Dodge, Fight Back, Parry; miejsca trafień w GURPS |
| Pule Storyteller | V20, W20, Exalted 3e, Exalted WoD | `dice-pool` | Tory ran z karami, stany bieżące (formy, anima), nadpisania dla wyników 1, które nie anulują sukcesów, blok `combat` oparty na pulach | Obszarowe Dyscypliny i Dary, jeśli nie zapisano ich jako wpisów |
| Forged in the Dark | Blades in the Dark, Trophy Dark | `dice-highest` | `keep`, `zeroDice`, zestaw kości `dark`, przedziały (6 / od 4 do 5 / od 1 do 3), tory z `onFull`, zegary, arkusz drużyny dla załogi | Walki, przez `gm.opposition: "game-master"` |
| Pule z postawami | Lasers & Feelings, autorska gra | `dice-pool` | `target` odczytywany z arkusza, `stances` (poniżej lub powyżej), `exact` dla dokładnego trafienia w próg, arkusz drużyny dla statku | Walki jako fikcja |
| Fate | Fate Core | `dice-sum` | Niestandardowe ścianki dla 4dF, przedziały dla remisu i sukcesu ze stylem | Wywołania i wymuszenia jako fabuła; walki jako fikcja |
| Kości narracyjne | Genesys | `symbol-pool` | `combat.kind: "symbol-pool"` z `symbols.spends`, pochłanianie obrażeń i zdrowie na zapełniającym się torze Wounds | Wydawanie zasobów w testach poza walkami |

**Praktyczne rady z tych konwersji:**

1. **Zacznij od kości, potem arkusza, potem tekstu mistrza gry.** Doprowadź do poprawnego rzutu jednego testu, zanim dodasz katalogi lub walkę.
2. **Używaj przedziałów wyników wszędzie, gdzie ma je twój system.** `text` każdego przedziału mówi modelowi, co dzieje się przy stole, co ma największe znaczenie w systemach narracyjnych.
3. **Wybierz brak bloku walki zamiast bloku tylko częściowo poprawnego.** System narracyjny działa lepiej z własnymi walkami aplikacji Marinara (lub przeciwnikami prowadzonymi przez mistrza gry) niż z blokiem walki, który modeluje jego zasady tylko w połowie.
4. **Jeśli piszesz walkę, zapewnij jej podstawy planszy**: `distance`, ruch, zasięgi broni dystansowej i przynajmniej jeden atak obszarowy. Każdej konwersji, którą testowaliśmy z AI, brakowało części tych elementów, a jej walki grzęzły lub nigdy nie wykorzystywały pozycji.
5. **Sprawdź ruch względem swojej skali.** Przy 2 metrach na pole stworzenie o szybkości 2 nie mogło wspinać się na wzgórza i walki grzęzły.
6. **Zapisuj swoje źródła.** Dla każdego zestawu zasad prowadź plik notatek wymieniający każdą zasadę źródłową i sposób jej konwersji, zwłaszcza tam, gdzie wybierasz między sprzecznymi interpretacjami. To pierwsza rzecz, o którą pytają recenzenci.
7. **Gdy Engine rzeczywiście nie ma danej mechaniki**, pozostaw ją mistrzowi gry w `gmReference` i zgłoś prośbę o funkcję z w pełni rozpisanymi przykładami. Wiele funkcji opisanych na tej stronie (przedziały wyników, `dice-highest`, `roll-against`, walki na symbolach, zegary, arkusze drużyny) istnieje dlatego, że poproszono o nie podczas konwersji.

<a id="versioning-testing-and-publishing"></a>
## Wersjonowanie, testowanie i publikowanie

**Znaczenie mają dwa numery wersji.** `version` twojego zestawu zasad to liczba całkowita zwiększana przy każdej publikacji zmian. Zainstalowana wersja nigdy nie jest nadpisywana. Gra z zaimportowanym zestawem zasad pozostaje przy swojej wersji, dopóki gracz nie wybierze **Update this game** (zaktualizuj tę grę) w zakładce Journal, więc import nigdy nie zmienia obliczeń trwającej kampanii. Gra z zestawem zasad z oficjalnego katalogu zawsze używa najnowszej zainstalowanej wersji. Wersja **Capability API** określa, jakich funkcji Engine potrzebuje twój plik. Manifest pakietu deklaruje `schemaVersion: 2` i `capabilityApi: { "major": 1, "minor": N }`, gdzie N jest najwyższą wersją podrzędną spośród wszystkich używanych kluczy, więc starszy Engine nigdy nie otrzymuje oferty twojego zestawu zasad. Zestawy zasad z oficjalnego katalogu wymagają co najmniej 1.374. Zwykły importowany plik nie potrzebuje żadnej deklaracji, ponieważ sprawdza go odczytujący go Engine.

**Cykl pracy nad szkicem** (edytuj, zwiększ `version`, zaimportuj, rozpocznij nową grę) opisuje sekcja [Zmiana już zaimportowanego zestawu zasad](writing-rulesets.md#change-a-ruleset-you-already-imported). Zwiększ `sheet.version`, gdy zmienia się struktura arkusza, i napisz migrację, gdy przenoszone są wartości.

**Testowanie.**

- Używaj linii `$schema`, aby edytor wyłapywał literówki i niewłaściwe typy podczas pisania.
- Zaimportuj plik (zobacz [Wypróbuj zestaw zasad](writing-rulesets.md#try-your-ruleset)). Zanim cokolwiek zostanie zapisane, import wskazuje pierwsze trzy problemy wraz ze ścieżkami, w tym nazwy, które na nic nie wskazują.
- Wykonaj kilka testów każdego zadeklarowanego rodzaju, w tym nadpisania, wydawanie zasobów i każdy przedział wyników. Dziennik pokazuje rzeczywiste obliczenia.
- Jeśli masz blok `combat`, rozegraj walki w każdym dozwolonym przez niego stylu (zobacz `combat.styles`), z towarzyszami AI, przeciw stworzeniom o każdym umyśle. Obserwuj zastoje (nikt nie może do nikogo dotrzeć), rażenie sojuszników obszarami i wrogów, którzy nigdy nie używają swoich najlepszych akcji.
- Włącz i wyłącz każdą warstwę oraz zmień język Engine, jeśli udostępniasz tłumaczenia.
- Jeśli Experience nakłada treści na twój zestaw zasad, `POST /api/game/experience/check` zgłasza, co nie pasuje.
- Poproś osobę testującą rozgrywkę, która nie zna twojego systemu, o stworzenie postaci w kreatorze.

**Publikowanie.** Możesz przesłać plik, przesłać plik pakietu `.ruleset.json`, opublikować zestaw zasad w publicznym repozytorium GitHub albo zgłosić go do oficjalnego katalogu. Sekcja [Udostępnianie zestawu zasad](writing-rulesets.md#sharing-your-ruleset) zawiera kroki i ograniczenia każdej z tych metod, a sekcja [Licencjonowanie](writing-rulesets.md#licensing) wyjaśnia, jakie teksty zasad możesz publikować. Aby dodać do zestawu zasad treść przygody bez zmieniania go, udostępnij Experience, którego pakiet map nakłada na niego dodatkową zawartość (zobacz [Warstwy, nakładki i migracje](#layers-overlays-and-migrations)).

### Zanim udostępnisz

- [ ] Identyfikatory są ostateczne i zgodne z zasadami identyfikatorów.
- [ ] `license` zawiera identyfikator SPDX i tekst uznania autorstwa, a żadne nazwy chronione znakami towarowymi nie są używane bez pozwolenia.
- [ ] Każdy rodzaj testu, nadpisanie, wydanie zasobów i przedział zostały rozegrane przynajmniej raz w grze.
- [ ] `gm.checkGuidance` i `gm.sheetGuidance` są krótkie, nigdy nie każą modelowi liczyć i są napisane własnymi słowami.
- [ ] Walki rozegrano w każdym stylu dozwolonym przez twój zestaw zasad lub ogranicza je `combat.styles`.
- [ ] Manifest pakietu deklaruje właściwą wersję podrzędną Capability API.
- [ ] `version` jest zwiększone względem ostatniego pliku, który ma ktokolwiek inny.
- [ ] Plik notatek wyjaśnia, jak przekonwertowano każdą zasadę źródłową.

## Powiązane przewodniki

- [Pisanie zestawów zasad Game mode](writing-rulesets.md)
- [Architektura trybu Game mode](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-mode-architecture.md), do zmieniania kodu zasad Engine
- [AI walki w trybie Game mode](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-combat-ai.md)
- [Game mode: gra z zestawem zasad](../game/rulesets.md)
