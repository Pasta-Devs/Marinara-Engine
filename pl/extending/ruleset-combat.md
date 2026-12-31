# Walka według zestawu zasad

Ta strona pomoże ci zdecydować, jak twój zestaw zasad uczestniczy w walce: blok `battle` pozwala systemowi walki aplikacji Marinara Engine korzystać z wartości z arkusza postaci, a blok `combat` rozstrzyga całą walkę według własnych reguł zestawu zasad, z jego bestiariuszem, planszą, reakcjami i testami przeciwstawnymi. Jest przeznaczona dla osób piszących zestawy zasad. Zanim zaczniesz, przeczytaj przewodnik [Pisanie zestawów zasad Game mode](writing-rulesets.md).

Jeśli twój zestaw zasad potrzebuje czegoś, czego Engine jeszcze nie potrafi, [otwórz zgłoszenie](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) w repozytorium Marinara Engine i opisz, czego potrzebują twoje zasady.

Sekcje na tej stronie:

- [Bitwy: udostępnienie karty systemowi walki Marinara](#battles-lending-the-sheet-to-marinaras-combat)
  - [Co bitwa odczytuje z karty i zapisuje na niej](#what-a-battle-reads-from-the-sheet-and-writes-back)
  - [Jak wpis staje się umiejętnością](#how-an-entry-becomes-a-skill)
- [Walka: starcie rozstrzygane przez twoje własne zasady](#combat-a-fight-your-own-rules-resolve)
  - [Co walka robi z twoim blokiem na serwerze](#what-a-fight-does-with-your-block-on-the-server)
  - [Na ekranie](#on-screen)
- [Wszystkie klucze](#every-key)
  - [Akcje i stany](#actions-and-conditions)
  - [Obrażenia i liczby zmieniane przez stan](#damage-and-numbers-a-condition-changes)
  - [Poziomy liczone jako stany](#levels-that-count-as-conditions)
  - [Testy przeciwstawne, umieranie, obrażenia i zagrożenie](#contests-dying-damage-and-threat)
  - [Klucze opisane w innych sekcjach](#keys-explained-elsewhere)
- [Ataki i obrażenia](#attacks-and-damage)
  - [Co walka odczytuje z `mechanics`](#what-a-fight-reads-from-mechanics)
- [Jak rozstrzygane są rzuty](#how-rolls-are-resolved)
  - [Cztery stopnie sukcesu](#four-degrees-of-success)
  - [Walka rzucana pulami: `dice-pool`](#a-fight-thrown-in-pools-dice-pool)
  - [Walka rzucana kośćmi symbolicznymi: `symbol-pool`](#a-fight-thrown-in-symbol-dice-symbol-pool)
- [Rzuty obronne, stany i umieranie](#saves-conditions-and-dying)
  - [Rzuty obronne przeciw stanom, obrażeniom lub magii](#saves-against-conditions-damage-or-magic)
  - [Stany z wartością](#conditions-with-a-value)
  - [Umieranie jako jeden licznik](#dying-as-one-counter)
- [Tury, akcje i testy przeciwstawne](#turns-actions-and-contests)
  - [Późniejsze ataki i akcje kosztujące więcej](#later-attacks-and-actions-that-cost-more)
  - [Testy przeciwstawne: chwytanie, pchanie, uwalnianie się](#contests-grabbing-shoving-breaking-free)
- [Stworzenia i przeciwnicy](#creatures-and-opponents)
  - [Stworzenia: bestiariusz odczytywany przez walkę](#creatures-a-bestiary-a-fight-reads)
- [Pozycje: walka na planszy](#positions-a-fight-on-a-board)
  - [Ruch i chodzenie kosztujące akcję](#movement-and-walking-that-costs-an-action)
  - [Inne sposoby poruszania się i latanie](#other-ways-of-moving-and-flying)
  - [Zasięg wręcz, zasięg dystansowy i obszary](#reach-range-and-areas)
  - [Linia widzenia, osłona i wysokość](#line-of-sight-cover-and-height)
  - [Uderzenia w odchodzącego](#strikes-at-somebody-walking-away)
  - [Jak przeciwnik korzysta z planszy](#what-an-opponent-does-with-a-board)
- [Okna: wstrzymywanie walki](#windows-holding-the-fight-open)
  - [Określanie chwili, na którą czeka wpis](#saying-which-moment-an-entry-waits-for)
  - [Odpowiedź na jedno zaklęcie lub tylko niektóre ciosy](#answering-one-spell-or-only-some-blows)
  - [Upadki, sojusznicy, cele i początki tur](#falls-allies-targets-and-turn-starts)
- [Jeszcze niedostępne](#not-yet)

<a id="battles-lending-the-sheet-to-marinaras-combat"></a>
## Bitwy: udostępnienie karty systemowi walki Marinara

Domyślnie bitwa nie odczytuje karty postaci. Tworzy walczących tak jak dotychczas, a walka nie zmienia punktów wytrzymałości na karcie postaci.

Opcjonalny blok `battle` zmienia to. Walka odczytuje liczby z karty i zapisuje wynik z powrotem na karcie. **Nie sprawia, że walka stosuje twoje zasady.** Marinara nadal wykonuje obliczenia rzutów kośćmi i ustala, kto kogo trafia i ile zadaje obrażeń. Dlatego zdrowie jest przenoszone jako ułamek maksimum, a nie twoja własna liczba: postać z połową zdrowia na karcie zaczyna walkę z połową paska zdrowia utworzonego dla niej przez aplikację Marinara Engine. Twoja 9-punktowa pula zdrowia nigdy nie trafia bezpośrednio do walki, w której jeden cios zadaje 12 obrażeń.

```json
"battle": {
  "health": { "pool": "grit" },
  "energy": { "pool": "luck" },
  "skills": [{ "list": "knacks" }]
}
```

- `health`: wymagane. Bieżąca pula stanowiąca punkty wytrzymałości postaci w walce. Musi należeć do pul w `sheet.live.pools`, a nie być listą, której wiersze są pulami. Tor zdrowia zapisuje się jako `{ "track": "harm" }`, tak jak w bloku `combat`.
- `energy`: opcjonalne. Bieżąca pula zużywana przez walkę, stająca się paskiem MP. Musi być inna niż `health`, ponieważ walka nie może zużywać punktów wytrzymałości do opłacania umiejętności.
- `slots`: opcjonalne. Bieżące pule zużywane przez walkę po jednym punkcie, każda z `level` od 1 do 9: `[{ "pool": "slots_1", "level": 1 }]`. Każdy poziom i każda pula mogą wystąpić tylko raz.
- `skills`: opcjonalne, do ośmiu. Listy karty, których wiersze stają się umiejętnościami bojowymi postaci. Liczą się tylko wiersze z twoich katalogów i tylko wtedy, gdy odpowiadający im wpis katalogu ma blok `mechanics`, ponieważ wiersz wpisany ręcznie nie ma liczb, których walka mogłaby użyć. `onlyWhen` wskazuje kolumnę logiczną, która musi być włączona w wierszu, np. przygotowane zaklęcie. `alwaysWhen` wskazuje kolumnę i wartość przepuszczającą wiersz mimo tego warunku, np. zaklęcia rzucane bez przygotowania. `alwaysWhen` jest wyjątkiem od `onlyWhen`, więc jest odrzucane, jeśli brakuje `onlyWhen`.

<a id="what-is-carried-in-and-what-is-carried-out"></a>
<a id="what-a-battle-reads-from-the-sheet-and-writes-back"></a>
### Co bitwa odczytuje z karty i zapisuje na niej

**Do walki**, dla każdego członka drużyny, którego kartę ma gra: udział puli zdrowia w jej maksimum ustala, na ile wypełniony jest pasek zdrowia walczącego na początku walki, pula energii staje się MP, każda pula komórek staje się komórkami danego poziomu, a oznaczone wiersze stają się umiejętnościami. Maksymalne punkty wytrzymałości, atak, obrona, szybkość i poziom pozostają własnymi liczbami Marinara. Postać z 0 w puli zdrowia zaczyna walkę powalona, a postać z wartością powyżej 0 zawsze zaczyna z co najmniej 1 punktem wytrzymałości, więc zaokrąglenie małego ułamka nie może nikogo znokautować.

**Na kartę**, po zakończeniu walki: Engine przelicza pozostałą część paska zdrowia walczącego na punkty jego puli zdrowia, a różnica wobec początku walki jest stosowana jako obrażenia lub leczenie. Energia i komórki są licznikami, nie ułamkami, więc zapisuje się je bez przeliczania. Wszystko podlega tym samym zasadom co przyciski karty; zmiana odrzucona przez kartę jest pomijana i zgłaszana, zamiast wymuszana. Walka, która nie zmieniła punktów wytrzymałości walczącego, nie zapisuje żadnej zmiany zdrowia, więc same dwa przeliczenia nie mogą zmienić karty.

**W żadną stronę**: rzuty ataku, rzuty obronne, koncentracja i dodatkowe efekty wyższego kosztu. Blok `mechanics` może je deklarować dla systemu walki, który je odczytuje. Blok `battle` ich nie stosuje i twój zestaw zasad nie powinien twierdzić inaczej.

Porzucona bitwa niczego nie zapisuje. Jeżeli usuniesz wiadomość rozpoczynającą walkę lub walka nie dojdzie do końca, karta się nie zmienia.

<a id="how-an-entry-becomes-a-skill"></a>
### Jak wpis staje się umiejętnością

Blok `mechanics` wpisu katalogu jest odczytywany następująco:

- `kind` staje się typem umiejętności. Wpisy `utility` i `rider` oraz wszystko oznaczone jako `reaction` są pomijane, ponieważ system walki Marinara ich nie obsługuje.
- `amount` ustala siłę umiejętności jako mnożnik własnego ataku walczącego, a nie liczbę obrażeń. Większe kości nigdy nie dają słabszej umiejętności, a mnożnik pozostaje w zakresie już używanym przez generowane umiejętności.
- `range` i `area.size` są dzielone przez `units.distance.perCell` katalogu, by uzyskać pola siatki, i nigdy nie są zaokrąglane do zera. Wybuch staje się swoim promieniem, stożek lub `box` połową swojego rozmiaru, a linia lub `wall` jednym polem. `attack` lub `debuff` z obszarem obejmuje każdego znajdującego się w nim wroga, `heal` lub `buff` z obszarem ma nadal jeden cel, a `friendlyFire` jest respektowane.
- `damageType` staje się żywiołem umiejętności. `targets` nie jest przenoszone: system walki Marinara ustala dozwolone cele leczenia, wzmocnienia lub ataku na podstawie typu umiejętności.
- `cost` puli energii staje się kosztem MP, a kilka kosztów energii jest sumowanych. `cost` dokładnie jednej komórki zużywa jedną komórkę tego poziomu. System walki Marinara pobiera jedną ilość energii albo jedną komórkę, nigdy oba naraz, więc wpis kosztujący dwie komórki, komórki dwóch poziomów lub komórkę i energię nie trafia do walki. Pomijany jest też wpis z kosztem z dowolnej innej puli, np. punktów wytrzymałości lub zasobu klasowego, ponieważ inaczej Engine pozwalałby postaci używać go za darmo.
- `buff` lub `debuff` staje się własnym wzmocnieniem lub osłabieniem Marinara. Walka nie stosuje innych efektów opisanych w tekście wpisu, np. usunięcia stanu z karty. Nie dodawaj `mechanics` do wpisu, którego efekt ma sens wyłącznie poza bitwą.

`coverage.combat` to osobne ustawienie i nadal oznacza to samo: ustawiaj je tylko wtedy, gdy bitwy stosują zasady twojego systemu.

<a id="combat-a-fight-your-own-rules-resolve"></a>
## Walka: starcie rozstrzygane przez twoje własne zasady

Przy powyższym bloku `battle` walka korzysta z liczb z karty, ale obliczenia nadal wykonuje Marinara. Opcjonalny blok `combat` służy do czegoś innego: określa, jak twoje zasady ROZSTRZYGAJĄ walkę. Ustawia parametry rodzaju walki udostępnianego przez Engine, tak jak `resolution` ustawia parametry rodzaju testu; wszystkie użyte w nim nazwy wybierasz samodzielnie. Istnieją trzy rodzaje: `attack-vs-defense`, w którym kości są sumowane i porównywane z liczbą, `dice-pool`, w którym walka rzuca własnymi pulami twojego zestawu `dice-pool` i liczy sukcesy (zobacz niżej Walka rzucana pulami), oraz `symbol-pool`, w którym walka rzuca kośćmi narracyjnymi twojego zestawu `symbol-pool` i wydaje to, co pozostaje po anulowaniu symboli (zobacz niżej Walka rzucana kośćmi symbolicznymi).

**Gra, której zestaw zasad deklaruje `combat`, prowadzi walki według twojego bloku.** Liczby drużyny są odczytywane z jej własnych kart, przeciwnicy pochodzą z twojego bestiariusza lub skali zagrożenia, każdą turę rozstrzygają twoje kości, a wszystkie wydatki i straty postaci są natychmiast zapisywane na jej karcie, więc zamknięcie zakładki w trakcie walki niczego nie gubi. Ekran bitwy używa twoich nazw: menu zawiera twoje ataki i zdolności, a na ekranie widać twoje budżety, stany i dziennik z rzeczywistymi obliczeniami. Funkcje, które nie są jeszcze obsługiwane, opisano w sekcji "Jeszcze niedostępne".

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "grit" },
  "defense": { "derived": "guard" },
  "initiative": { "dice": { "count": 2, "sides": 6 }, "modifier": { "abilityMod": "wits" } },
  "attackRoll": { "dice": { "count": 2, "sides": 6 } },
  "economy": { "budgets": [{ "id": "act", "label": "Action", "per": "turn", "count": 1 }] },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act" }],
  "standard": ["dodge", "help"],
  "conditions": [
    { "condition": "shaken", "effects": ["own-attacks-disadvantage", "ends-on-damage"] },
    { "condition": "pinned", "effects": ["cannot-act", "speed-zero"] }
  ]
}
```

To skrócona kopia bloku Ember Roads: pełna wersja w pliku [`ember-roads.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/ember-roads.json) zawiera też `distance`, ruch, zasięg, stan `wounded`, poziomy, testy, testy przeciwstawne i skalę zagrożenia. Testowa kopia 5e w aplikacji Engine używa tych samych kluczy dla systemu d20:

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "hp" },
  "defense": { "field": "ac" },
  "initiative": { "dice": { "count": 1, "sides": 20 }, "modifier": { "derived": "initiative" } },
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "advantage": true,
    "naturals": { "max": "critical", "min": "miss" },
    "critical": "double-dice"
  },
  "economy": {
    "budgets": [
      { "id": "action", "label": "Action", "per": "turn", "count": 1 },
      { "id": "bonus", "label": "Bonus action", "per": "turn", "count": 1 },
      { "id": "reaction", "label": "Reaction", "per": "turn", "count": 1 }
    ],
    "movement": { "field": "speed" }
  },
  "abilities": [
    {
      "list": "spells",
      "onlyWhen": "prepared",
      "alwaysWhen": { "column": "level", "equals": 0 },
      "budget": "action",
      "toHit": { "derived": "spell_attack" },
      "saveDifficulty": { "derived": "spell_save_dc" }
    }
  ],
  "concentration": { "text": "concentration", "save": "con_save", "floor": 10, "fromDamage": 0.5 }
}
```

<a id="what-a-fight-does-with-your-block-on-the-server"></a>
### Co walka robi z twoim blokiem na serwerze

Gra, której zestaw zasad deklaruje `combat`, otrzymuje walkę rozstrzyganą przez ten blok, w tym samym zapisanym obiekcie bitwy, którego Engine używał dotychczas:

- **Kto uczestniczy w walce.** Mistrz Gry wskazuje walczących; Engine odczytuje liczby każdego członka drużyny z jego własnej karty. Członek bez karty dla twojego zestawu zasad jest odrzucany imiennie, zamiast otrzymać liczby, których nie ma w twoim zestawie.
- **Skąd pochodzą liczby przeciwnika**, w tej kolejności: stworzenie wskazane przez Mistrza Gry w bestiariuszu, następnie stworzenie o etykiecie pasującej do imienia przeciwnika, potem blok statystyk zaproponowany przez Mistrza Gry dla tej walki i ograniczony do skali zagrożenia, a na końcu zwykłe stworzenie zbudowane z liczb poziomu zagrożenia. Każdy wariant zastępczy i każde ograniczenie jest zapisywane zwykłymi słowami, by walka mogła wyjaśnić działanie. Zestaw zasad bez wpisu bestiariusza, propozycji i skali zagrożenia odrzuca walkę zamiast wymyślać przeciwnika.
- **Karty są zapisem stanu.** Zdrowie, pule, stany, koncentracja i liczniki zasad umierania są zapisywane przez własne reguły karty po każdej zaakceptowanej akcji, więc ponowne wczytanie w trakcie walki pokazuje dokładnie jej ostatni stan; nie ma końcowego rozliczenia bitwy, które mogłoby się z nim nie zgadzać.
- **Menu określa jedyne dozwolone działania.** Każdy uczestnik walki, gracz lub przeciwnik, wybiera identyfikator z tego samego menu generowanego przez blok. Przeciwnik prowadzony przez Engine wybiera z niego według własnej taktyki Engine, a gdy przeciwnika prowadzi Mistrz Gry, otrzymuje on twoje liczby i prośbę o wybór jednego identyfikatora z tego samego menu, bez ujawniania przyszłych wyników kości.
- **Twoje kości.** Walka przechowuje własne ziarno losowe i pozycję w sekwencji rzutów, więc po odczycie z dysku kontynuuje z tymi samymi wynikami rzutów, które wypadłyby bez ponownego wczytania.

<a id="on-screen"></a>
### Na ekranie

Walka jest pokazywana na ekranie bitwy z użyciem twoich nazw. Menu zawiera twoje ataki, zdolności, testy przeciwstawne i wymienione akcje standardowe; każda wskazuje koszt z twoich budżetów i pul. Widać kolejność tur, rundę, każdy nazwany stan z pozostałymi rundami, punkty tymczasowe, koncentrację i dwa liczniki zasad umierania. Reguła umierania z `kind: "value"` jest pokazana jako jeden licznik narysowany kropkami, ze zranieniem i zagładą obok, gdy są powyżej 0. Dziennik opisuje każdy test: "Mira's recovery check: 15 against 12, success. Dying 2 to 1." Podsumowanie walki dla Mistrza Gry podaje umieranie, zranienie i zagładę liczbami. Dziennik pokazuje rzeczywiste obliczenia w twoich pojęciach: "Juno attacks Rust jackal with Road axe: 8 (5 + 3) + 3 = 11 against Guard 6, a hit." Każda zaakceptowana akcja jest natychmiast zapisywana na karcie, więc ponowne wczytanie w trakcie walki pokazuje poprawne liczby. Po walce Mistrz Gry otrzymuje informację, by nie zmieniać tych liczb ponownie.

Walka z pozycjami jest rysowana na planszy zamiast w widoku portretów; działania gracza opisuje sekcja Pozycje. Każda odległość na planszy, w menu i dzienniku jest podawana w TWOJEJ jednostce: "Juno moves to 4, 6 for 6 paces and has 2 paces left."

<a id="every-key"></a>
## Wszystkie klucze

Oto wszystkie klucze bloku `combat`, wraz z przyjmowanymi wartościami i opisem działania.

- `kind`: `"attack-vs-defense"` (jedna strona rzuca kośćmi przeciw obronie drugiej; trafienie zadaje obrażenia), `"dice-pool"` (zobacz Walka rzucana pulami) lub `"symbol-pool"` (zobacz Walka rzucana kośćmi symbolicznymi). Każdy z poniższych kluczy znaczy to samo we wszystkich rodzajach i jest odczytywany tak, jak dany rodzaj odczytuje liczby.
- `health`: wymagane. To, co pomniejszają obrażenia w walce. Albo `{ "pool": "grit" }`, bieżąca pula pomniejszana liczbowo, której bufor tymczasowy, jeśli istnieje, pochłania obrażenia jako pierwszy; albo `{ "track": "harm" }`, tor ran, który jest ZAZNACZANY. Tor ran wymaga obok `damageKinds`. Można też podać `{ "track": "wounds" }`, wskazując zwykły tor (bez `levels` ani `boxes`), który WYPEŁNIA SIĘ od `min` do `max` (Capability API 1.383): obrażenia dodają punkty, leczenie je odejmuje, a tor przy `max` oznacza wyeliminowanie z walki, tak jak pula przy zerze. Tak działa Wounds z Genesys, z Wound Threshold jako `max`; system, w którym pada się dopiero PO przekroczeniu progu, ustawia `max` o jeden wyżej od niego. Zwykły tor zdrowia zaczyna od `default` (nie `startFrom`), nie może zaczynać przy `max` i nie przyjmuje `damageKinds`. `max` obliczane przez arkusz jest indywidualne dla każdej postaci, tak jak maksimum puli. Żaden tor nie przyznaje punktów tymczasowych.
- `defense`: wymagane, odwołanie do wartości. Pole wypełniane przez gracza albo obliczana przez ciebie wartość pochodna.
- `initiative`: wymagane. Kości rzucane raz na początku i opcjonalne odwołanie do modyfikatora. Remis wygrywa wyższy modyfikator, następnie kolejność tworzenia uczestników walki. `"each": "round"` ponownie rzuca inicjatywą wszystkich na początku każdej nowej rundy, z modyfikatorem w jego ówczesnej wartości (więc modyfikator odczytujący tor ran jest niższy po zranieniu postaci), a runda zaczyna się od tego, kto jest pierwszy w nowej kolejności. Capability API 1.47. Walka `dice-pool` może zamiast tego rzucać inicjatywą jako pulą: `pool` (odwołanie do wartości) to liczba kości, a ich sukcesy plus `plus` dają wartość, bez `dice` ani `modifier` obok. `resource`, które wymaga `pool`, zachowuje tę wartość i pozwala atakom ją przesuwać (zobacz niżej "Inicjatywa przesuwana atakami"). Capability API 1.48.
- `attackRoll`: wymagane przy `attack-vs-defense` i odrzucane przy `dice-pool` i `symbol-pool`, które rzucają pulami z twojego `resolution`. Kości, informacja, czy system rzuca dwa razy i zachowuje jeden wynik (`advantage`), działanie skrajnych ścian pojedynczej kości (`naturals.max`: `critical`, `hit` lub `none`; `naturals.min`: `miss` lub `none`) oraz wpływ trafienia krytycznego na obrażenia (`critical`: `double-dice` ponownie rzuca kośćmi obrażeń, `max-dice` dodaje raz ich najwyższe wyniki, `double-total` zadaje dwa razy tyle, co wypadło w rzucie ciosu, `none` oznacza zwykłe trafienie; zobacz [Cztery stopnie sukcesu](#four-degrees-of-success)). Szczególne wyniki naturalne wymagają jednej kości, dokładnie jak przy testach. Rzuty obronne w walce używają tych samych kości. `criticalFrom` poszerza zakres trafienia krytycznego: to wartość odczytywana z karty atakującego, będąca najniższym naturalnym wynikiem liczonym jako trafienie krytyczne, np. `{ "field": "critical_from" }` dla Championa z 5e, którego karta podaje 19. Jest ograniczana do najwyższej ścianki kości, wartość poniżej 2 oznacza brak zakresu (tylko najwyższa ścianka, jak u postaci, której pole pozostawiono na 0) i wymaga pojedynczej kości z `naturals.max` ustawionym na `critical`. Capability API 1.81. `outcomes: "resolution"` sprawia, że ataki i rzuty obronne czytają twoje przedziały wyników (zobacz [Cztery stopnie sukcesu](#four-degrees-of-success)). `multipleAttack` (Capability API 1.856) odejmuje karę od każdego ataku po pierwszym w turze: `steps` wymienia kary, od -100 do 0, najwyżej sześć, a ostatnia się powtarza. `[-5, -10]` oznacza brak kary przy pierwszym ataku, -5 przy drugim i -10 przy trzecim oraz każdym następnym. `lighter` ma kroki dla ataków oznaczonych `lighter`, a jego opcjonalna `column` nazywa kolumnę typu tak lub nie, która oznacza wiersze twoich list `attacks`. Walka dice-pool lub symbol-pool odrzuca `multipleAttack`, bo ta kara działa tylko przy sumowanym rzucie. Zobacz [Późniejsze ataki i akcje kosztujące więcej](#later-attacks-and-actions-that-cost-more).
- `economy`: wymagane. `budgets` określa zasoby, które można wydać w turze. Każdy budżet ma identyfikator, etykietę, `per` (`turn` uzupełnia na początku własnej tury posiadacza, `round` na początku nowej rundy) i `count`. PIERWSZY zadeklarowany budżet jest główny i zużywa go akcja standardowa. `movement` to opcjonalne odwołanie do wartości: odległość ruchu w jednej turze, we własnej jednostce odległości. Odczytuje ją walka na planszy (zob. Pozycje). `movementCosts` (Capability API 1.864) sprawia, że chodzenie kosztuje budżet, zob. **Chodzenie, które kosztuje akcję** w części [Pozycje](#positions-a-fight-on-a-board).
- `attacks`: opcjonalne. Listy karty, których wiersze są bronią. `name` to kolumna tekstowa nadająca wierszowi nazwę, `damage.dice` to kolumna kości, a każde z `toHit.ability`, `toHit.proficiency`, `toHit.bonus`, `damage.ability`, `damage.bonus` i `damage.type` wskazuje kolumnę tej samej listy. Kolumna `ability` to `enum` zawierające identyfikator jednej z twoich cech; inna wartość niczego nie dodaje. Kolumna `proficiency` to `boolean`; gdy jest włączona, dodaje premię z biegłości. Wiersz bez czytelnych kości nie jest atakiem, więc lina na tej samej liście pozostaje liną. `toHit.skill` wskazuje kolumnę `enum` zawierającą identyfikator jednej z twoich umiejętności: wiersz dodaje taką samą premię jak test tej umiejętności. Jeśli wiersz wskazuje własne `ability`, ten atrybut zastępuje atrybut umiejętności, tak jak `with=` przy teście (Capability API 1.47). `abilityChoices` przypisuje wartości z kolumny atrybutu wiersza dwa lub więcej identyfikatorów twoich atrybutów (Capability API 1.793): wiersz, który ją odczytuje, wykonuje atak z tym atrybutem, który dodaje najwięcej do trafienia, i zadaje obrażenia z tym samym atrybutem. Służy to właściwości Finesse z SRD 5.1, zapisanej jako `{ "finesse": ["str", "dex"] }`, z `finesse` wśród wartości kolumny. Wartość jest odrzucana, jeśli sama jest atrybutem, wskazuje atrybut, którego nie ma w twoim arkuszu postaci, albo nie jest dostępna w kolumnie atrybutu. `toHit.sheetBonus` (Capability API 1.800) dodaje do trafienia liczbę z arkusza postaci: `value` to dowolne odwołanie do wartości, a `when: { "column": ..., "equals": ... }` ogranicza tę premię do wierszy, których kolumna zawiera tę wartość. Styl walki Archery z SRD 5.1, "+2 premii do rzutów ataku wykonywanych bronią dystansową", odczytuje `listSum` kolumny zdolności w wierszach, których `reach` wynosi 0, więc rzucony sztylet nie otrzymuje tej premii. `strikes` to opcjonalne odwołanie do wartości określające liczbę uderzeń przy każdym zużyciu budżetu listy. Użycie wiersza, gdy nie masz uderzeń w zapasie, zużywa budżet i daje pozostałe uderzenia. Dopóki masz uderzenia w zapasie, każdy wiersz deklarujący `strikes` nie kosztuje budżetu, więc możesz zmienić broń lub cel i poruszać się między uderzeniami. `strikesCappedBy` wskazuje kolumnę logiczną ograniczającą JEJ WŁASNY wiersz do jednego uderzenia, niezależnie od liczby kupowanej przez listę, dla broni strzelającej raz na turę bez względu na liczbę ataków właściciela: powstała dla właściwości Loading z SRD 5.1. Na liście kupującej i tak jedno uderzenie jest bez znaczenia i jest odrzucana. Zapas uderzeń należy do WALCZĄCEGO, nie do jednej listy: postać z dwiema listami broni deklarującymi `strikes` korzysta z tego samego zapasu niezależnie od użytego wiersza. Jest on zerowany na końcu tury, w której go kupiono. Lista bez `strikes` daje jedno uderzenie za zużycie budżetu, jak każda walka przed wprowadzeniem tego klucza.

  ```json
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "strikes": { "field": "attacks_per_action" },
    "damage": { "dice": { "column": "damage" } }
  }
  ```

<a id="actions-and-conditions"></a>
### Akcje i stany

- `abilities`: opcjonalne. Listy karty, których wiersze oznaczone katalogiem są zdolnościami, filtrowane przez `onlyWhen` i `alwaysWhen` tak samo jak `battle.skills`. Działanie każdej określa `mechanics` jej wpisu; blok wskazuje domyślny `budget`, dodawane `toHit` dla wpisu z rzutem na trafienie oraz `saveDifficulty`, przeciwko któremu wykonuje się rzut obronny wpisu. Wpis wymagający rzutu obronnego, własnego lub kończącego nakładany stan, jest odrzucany, jeśli lista docelowa nie ma `saveDifficulty`: rzut przeciwko niczemu zawsze byłby udany. Z Capability API 1.108 `byColumn: { "column": "class", "values": { "cleric": { "toHit": { "derived": "spell_attack_cleric" }, "saveDifficulty": { "derived": "spell_dc_cleric" } }, "wizard": { "toHit": { "derived": "spell_attack_wizard" }, "saveDifficulty": { "derived": "spell_dc_wizard" } } }` wybiera odwołania według klasy wiersza. Kleryk 3 / czarodziej 2 może wywieść atak kleryka z biegłości plus Wisdom, a trudność z 8 plus tego ataku, a odpowiednie wartości czarodzieja z Intelligence. Kolumna musi istnieć na liście źródła, a `values` zawiera od 1 do 20 wpisów. Każdy wpis może zastąpić dowolne z odwołań; pominięte odwołanie, brak wartości kolumny lub wartość spoza listy zachowuje własne odwołanie źródła. Walka, podsumowanie wiersza na karcie i podsumowanie dla Mistrza Gry odczytują te same liczby dla każdego wiersza. Zarówno `stamp`, jak i `byColumn` wymagają schemaVersion 2 i capabilityApi 1.108 lub nowszego. `actions` (Capability API 1.856) to `{ "column": "beats" }`: ile ze swojego budżetu zużywa jedno użycie wiersza, odczytane z kolumny liczbowej tej samej listy. Liczy się liczba całkowita od 1 do 10. Puste pole, 0 lub cokolwiek innego odczytuje się jako 1. Własne `mechanics.actions` wpisu ma pierwszeństwo. Zobacz [Późniejsze ataki i akcje kosztujące więcej](#later-attacks-and-actions-that-cost-more). `invented: false` (Capability API 1.874): przeciwnik wymyślony przez Mistrza Gry nie dostaje nic z tej listy, bez względu na to, czy jest bossem, np. zaklęć pakietu 2e. Karta stworzenia z bestiariusza nadal ją dostaje, tak samo jak karta drużyny. Akceptowane jest tylko `false`; pomiń klucz, aby wymyśleni przeciwnicy mogli mieć tę listę.
- `standard`: opcjonalne, z zamkniętej listy `dash`, `disengage`, `disarm`, `dodge`, `help`, `hide`, `ready`, `search`. `dodge` (ataki przeciw unikającemu rzuca się dwa razy i zachowuje gorszy wynik) i `help` (następny atak wspieranego sojusznika rzuca się dwa razy i zachowuje lepszy wynik) są zawsze rozstrzygane. `dash` (ponowny przydział tego samego ruchu) i `disengage` (nikt nie uderza cię za odejście w tej turze) są rozstrzygane na planszy, a poza nią odnotowywane. `hide` tylko oznacza swojego użytkownika jako ukrytego, chyba że `combat.hiding` dodaje rzut (Capability API 1.287). `ready` tylko oznacza swojego użytkownika jako przygotowanego i nie zachowuje akcji na później, chyba że ustawiono `combat.readying` (Capability API 1.288); [Ready](ruleset-mechanics.md) opisuje oba. `search` szuka ukrytych i wymaga `combat.hiding`, a `disarm` rozbraja pułapkę, której strefa na to pozwala (zob. [Strefy działające etapami, glify i pułapki](ruleset-mechanics.md#zones-in-stages-glyphs-and-traps)).
- `standardCosts`: opcjonalne (Capability API 1.856). Ile ze swojego pierwszego budżetu zużywa akcja standardowa, gdy to więcej niż jeden: `{ "ready": 2 }` sprawia, że Ready kosztuje dwa. Każda cena to liczba całkowita od 1 do 10, a każda nazwana akcja musi być na twojej liście `standard`. Akcja standardowa, którą wpis przyznaje na innym budżecie, nadal kosztuje jeden z tego budżetu.
- `standardEffects`: opcjonalne. Dodaje efekty do akcji standardowej. Obecnie obsługują je tylko `dodge` i `help`. `{ "dodge": { "saves": ["dex_save"] } }` określa, które twoje rzuty obronne unikający wykonuje dwa razy z zachowaniem lepszego wyniku przez czas trwania uniku. Wskazuj tylko rzuty zadeklarowane na karcie i tylko gdy lista `standard` zawiera `dodge`. Pominięcie zachowuje dotychczasowe działanie uniku: trudniej trafić i nic więcej. `{ "help": { "beside": true } }` (Capability API 1.771) udostępnia akcję pomocy tylko obok przeciwnika, a pomoc działa tylko przeciwko przeciwnikowi, który znajdował się obok pomagającej postaci; wymaga `help` na twojej liście `standard`.
- `conditions`: opcjonalne. Określa, co każdy z TWOICH identyfikatorów stanów robi w walce. Walka korzysta ze stanów na karcie, więc zatruta postać pozostaje zatruta po walce. Efekty tworzą zamkniętą listę: `own-attacks-advantage`, `own-attacks-disadvantage`, `attacks-against-advantage`, `attacks-against-disadvantage`, `attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `cannot-act`, `cannot-react`, `speed-zero`, `half-move-to-stand`, `ends-on-damage`, `own-saves-advantage`, `own-saves-disadvantage`, `own-checks-advantage`, `own-checks-disadvantage`, `resist-all`, `cannot-target-source`, `cannot-target-source-side` (1.278), `cannot-approach-source`, `cannot-heal` (1.191), `cannot-heal-nonmagical` (1.261), `attacks-against-no-advantage` (1.417), `cannot-harm` (1.457) i `criticals-against-normal` (1.510). Ostatnie pięć opisuje [Mechanika wpisów zestawu zasad](ruleset-mechanics.md). `failsSaves` wskazuje rzuty obronne automatycznie nieudane w tym stanie. Sześć efektów wymagających odległości lub ruchu (`attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `speed-zero`, `half-move-to-stand`, `cannot-approach-source`) odczytuje walka na planszy; poza nią nie działają (zob. Pozycje). Uczestnik walki z `cannot-react` nigdy nie jest pytany, czy chce uderzyć odchodzącego przeciwnika. Stan może też zawierać następujące klucze:
  - `modifiers`: liczby zmieniane przez stan, dopóki trwa. Zobacz niżej Liczby zmieniane przez stan.
  - `saves`: których rzutów obronnych dotyczą dwa efekty rzutów obronnych i modyfikatory rzutów obronnych. Pominięcie oznacza wszystkie rzuty obronne. `saves` jest odrzucane, jeśli stan nie ma ani efektu, ani modyfikatora rzutu obronnego.
  - `skills`: których umiejętności dotyczą dwa efekty testów i modyfikatory testów bez własnego `skills`. Pominięcie oznacza wszystkie umiejętności. `skills` jest odrzucane, jeśli stan nie ma ani efektu, ani modyfikatora testu. Testy przeciwstawne w walce używają własnych testów walki, a nie umiejętności, więc efekt ograniczony do umiejętności nigdy nie stosuje się do testu przeciwstawnego. Korzysta z niego test jednej z tych umiejętności poza walką (zob. [Testy poza walką](ruleset-items.md#checks-outside-a-fight)). Capability API 1.53.
  - `whileSourceInSight`: co działa tylko wtedy, gdy osoba nakładająca stan znajduje się w polu widzenia posiadacza. `true` uzależnia od widoczności cały stan. Lista własnych efektów stanu uzależnia od niej tylko te efekty; pozostałe działają zawsze. Użyj listy na przykład dla strachu, który zabrania zbliżenia niezależnie od tego, czy widać jego źródło. Wskazanie efektu nieobecnego w stanie jest odrzucane. Bez planszy nie ma linii widzenia, którą można zablokować, więc wszystko działa zawsze.
  - `endsWhenSourceDown`: stan znika natychmiast po powaleniu osoby, która go nałożyła.
  - Zmysły (Capability API 1.127): `lacks` stanu wskazuje zmysły, których posiadacz nie ma, a `mechanics.needs` wpisu katalogu lub `needs` akcji stworzenia wskazuje zmysły, które cel musi mieć, aby efekt na niego zadziałał. Dla Deafened z 5e zapisz `"lacks": ["hearing"]`; dla Command zapisz w jego mechanice `"needs": ["hearing"]`. Ogłuszony cel nie pojawia się w menu celów Command. Efekt obszarowy lub wielocelowy wymagający słuchu całkowicie pomija taki cel: bez rzutu obronnego, obrażeń i stanów. Gdy Deafened się skończy, cel znów jest dozwolony. Każda lista ma od jednego do czterech unikalnych identyfikatorów zmysłów, we własnych słowach zestawu; Engine nie zna żadnych nazw zmysłów.
  - Użycie tylko wtedy, gdy pozwala na to karta (Capability API 1.166): `mechanics.usableWhen` wpisu katalogu to `{ "value": <value reference>, "atLeast": n, "atMost": n }` (jedna granica lub obie). W walce wpis jest oferowany, w turze posiadacza lub w oknie reakcji, tylko wtedy, gdy wartość odczytana z karty, stanu bieżącego i przedmiotów posiadacza mieści się w granicach; odczytuje się ją przy każdym rysowaniu menu. Protection z 5e wymaga tarczy w ręce: `"usableWhen": { "value": { "itemStat": { "from": "worn", "pick": "count", "category": "shield" } }, "atLeast": 1 }`. "Bez ciężkiego pancerza" z Rage to to samo z `"atMost": 0` dla liczby ciężkich pancerzy. Stworzenie zapisane jako blok statystyk nie ma karty, więc to ograniczenie go nie dotyczy.
  - Stany nakładane tylko wtedy, gdy pozwala na to karta nakładającego (Capability API 1.167): wpis `applies` w mechanice wpisu katalogu lub w użyciu przedmiotu może zawierać `"when"` o tej samej postaci co `usableWhen`. Odczytuje się je z karty, stanu bieżącego i przedmiotów tego, kto nakłada stan, w chwili nakładania, a wpis poza granicami jest pomijany; pozostałe nadal działają. Rage z 5e nakłada `raging` i jeden z trzech stanów obrażeń w granicy czterech wpisów: `{ "condition": "raging_damage_2", "duration": { "rounds": 10 }, "when": { "value": { "derived": "barbarian_level" }, "atMost": 8 } }`, a potem `raging_damage_3` z `"atLeast": 9, "atMost": 15` i `raging_damage_4` z `"atLeast": 16`. Nakładający bez karty nakłada każdy wpis. Blok statystyk stworzenia i `onEnd` stanu nie mają karty nakładającego do odczytania, więc `when` jest tam odrzucane. Wymaga schemaVersion 2 i capabilityApi 1.167 lub nowszego.
  - Typy stworzeń i testy celu (Capability API 1.168): `combat.creatureTypes` wymienia, czym może być uczestnik walki, `{ "types": [{ "id": "dragon", "label": "Dragon" }, ...], "tags": [{ "id": "devil", "label": "devil" }], "field": "race", "default": "humanoid" }`.
    Stworzenie wskazuje własne `type` i `tags`; typ postaci to wartość pola tekstowego lub wyboru `field`, jeśli jest jednym z typów, a w przeciwnym razie `default` (postacie z 5e to humanoidy). Test celu to `{ "types": [...], "tags": [...] }` i jest spełniony przy dowolnym dopasowaniu; uczestnik walki bez typu i bez tagów nigdy nie pasuje. Umieszcza się go w trzech miejscach: `targetIs` klauzuli obrażeń zadaje tę klauzulę tylko pasującemu celowi (dragon slayer: `"plus": [{ "dice": "3d6", "type": "slashing", "targetIs": { "types": ["dragon"] } }]`, woda święcona: `{ "dice": "2d6", "type": "radiant", "targetIs": { "types": ["fiend", "undead"] } }`); `targetIs` wpisu `applies` nakłada ten stan tylko na pasujący cel; a `mechanics.targetTypes: { "is": test, "not": test }` określa, kogo w ogóle można wybrać lub objąć (Animal Friendship: `{ "is": { "types": ["beast"] } }`; Sleep: `{ "not": { "types": ["undead"] } }`). Obszar omija każdego, kogo wyklucza `targetTypes`. Prognoza liczy klauzulę `targetIs` tylko przeciw celowi, którego by dotyczyła; zwykła średnia na karcie ją pomija. Panel bitwy i Mistrz Gry widzą typ i tagi każdego uczestnika walki. Wymaga schemaVersion 2 i capabilityApi 1.168 lub nowszego.
  - Zakończenia stanów (Capability API 1.125): Charm Person używa `"endsWhen": ["harmed-by-source-side"]`. Obrażenia większe od zera od tego, kto nałożył stan, lub od kogokolwiek z jego strony albo wymierzenie przez nich w posiadacza ataku, rzutu obronnego lub szkodliwego stanu kończy stan po pełnym rozstrzygnięciu szkodliwej akcji, nawet jeśli atak chybi lub rzut obronny się powiedzie. `"saveWhenDamaged": true` powtarza rzut obronny z tury przy obrażeniach: każde obrażenia większe od zera powtarzają `saveEnds` nakładającej akcji z zapisaną trudnością; sukces kończy stan. Bez zapisanego rzutu obronnego lub trudności nic nie jest rzucane. Hypnotic Pattern używa `"endsWhen": ["damaged"]` i `"shakeOff": { "budget": "action" }`: dowolne obrażenia większe od zera natychmiast go kończą, a inny uczestnik walki po stronie posiadacza może w swojej turze wydać ten budżet, aby go zakończyć. `shakeOff.reach` jest w jednostce odległości zestawu i domyślnie wynosi jedno pole; bez planszy żadna odległość nie jest mierzona. Ekonomia musi deklarować ten budżet. `endsWhen` ma od jednego do sześciu unikalnych wpisów; pozostałe to `attacked` i `ally-harmed-in-sight` (Capability API 1.278) oraz `healed` i `healed-by-magic` (Capability API 1.684). Te klucze nie zmieniają zakończeń przy upadku źródła i przy końcu koncentracji. Dla rzutu obronnego wykonywanego tylko przy obrażeniach większych od zera, nigdy na początku ani na końcu tury, użyj `saveEnds.at: "damaged"` (Capability API 1.129): applies z Dominate Person to `{"condition":"dominated","duration":"until-save","saveEnds":{"save":"wis_save","at":"damaged"}}`, które rzuca raz na cios z zapisaną trudnością nakładającej akcji, bez potrzeby `saveWhenDamaged`.
  - `value` (Capability API 1.860): liczba, którą stan przechowuje, na przykład frightened 2. Ma postać `{ "max": 4, "decreases": { "at": "turn-end", "by": 1 } }`, a `decreases` jest opcjonalne. Zob. [Stany z wartością](#conditions-with-a-value).
  - Ekonomia akcji (Capability API 1.76), tak jak zmieniają ją Haste i Slow:
    - `budgets`: `[{ "budget": "haste", "flat": 1 }]` daje posiadaczowi w każdej turze o tyle więcej (lub mniej) jednostek budżetu tury, nigdy poniżej zera. Zmienić w ten sposób można tylko budżet uzupełniany `per` turę. Budżet można zadeklarować z `"count": 0` dla takiego, który uzupełnia tylko stan, a ekran pokazuje go tylko wtedy, gdy ktoś go ma. Wymyślony przeciwnik nigdy go nie wydaje.
    - `grants`: `{ "budget": "haste", "standard": ["dash", "disengage", "hide"], "attacks": true, "items": true }`
    określa, na co można wydać ten budżet: wskazane akcje standardowe (z własnej listy `standard` zestawu, nigdy na pierwszym budżecie, gdzie każda akcja standardowa już jest), jeden atak bronią z pojedynczym uderzeniem (niezależnie od tego, ile uderzeń dałaby akcja; dla stworzenia atak z jego bloku statystyk w jeden cel, nigdy wielokrotny atak) oraz użycie przedmiotu: `true` dla dowolnego przedmiotu albo `{ "tags": ["mundane"] }` tylko dla przedmiotu z jednym z tych tagów (Use an Object z 5e dotyczy przedmiotu zwykłego, nigdy aktywacji przedmiotu magicznego). Te opcje są oferowane, gdy budżet, który zwykle zużywają, się wyczerpie, i tylko we własnej turze posiadacza. Przyznany budżet nigdy nie opłaca reakcji.
    - `exclusive`: `["action", "bonus"]`, dwa budżety, z których tura zużywa tylko jeden: wydanie któregokolwiek opróżnia drugi.
    - `attacksPerTurn`: ile ataków (akcji z rzutem na trafienie, każdej atakującej części sekwencji i testu przeciwstawnego zastępującego uderzenie, np. pochwycenia) posiadacz wykonuje we własnej turze, niezależnie od tego, co dałaby akcja. Reakcja w turze kogoś innego nie jest ani ograniczana, ani liczona.
    - `onEnd`: `{ "applies": [{ "condition": "lethargic", "duration": { "rounds": 1 } }] }`, to, co stan zostawia po sobie, gdy kończy się na dobre (upływa jego czas, kończy go rzut obronny lub obrażenia, przerwana zostaje koncentracja), nigdy gdy zostaje nałożony ponownie. Trwa pewną liczbę `rounds` (nigdy `"until-save"` ani `"instant"`). Pozostawiony w środku tury posiadacza zaczyna odliczać rundy od następnej tury, więc jedna runda to cała następna tura.
  - Gdy walka się kończy, niezależnie od tego jak, każdy stan nałożony przez walkę z czasem trwania w rundach, `endsAfter` lub koncentracją znika z karty bez uruchamiania `onEnd`, a koncentracja się kończy. Stan bez czasu trwania (powalenie po upadku) pozostaje.

<a id="damage-and-numbers-a-condition-changes"></a>
### Obrażenia i liczby zmieniane przez stan

`own-saves-advantage` i jego przeciwieństwo rzucają obronę dwa razy z zachowaniem jednego wyniku, dokładnie jak atak, i wzajemnie się znoszą. `own-checks-advantage` i jego przeciwieństwo robią to samo ze stroną posiadacza w teście przeciwstawnym, bo tam walka wykonuje testy atrybutów, oraz z jego testami poza walką. `resist-all` zmniejsza o połowę każdy rodzaj obrażeń, oprócz działania własnych odporności celu, i tak samo znosi się z podatnością. `cannot-target-source` zabrania posiadaczowi kierowania czegokolwiek na osobę, która nałożyła stan (`cannot-target-source-side`, 1.278: ani na nikogo z jej strony, chyba że jest to strona posiadacza), a `cannot-approach-source` zabrania zbliżenia się do niej bardziej niż z obecnego pola, także na trasie: obejście do równie odległego pola jest nadal oferowane, ale trasa przechodząca bliżej i wychodząca po drugiej stronie już nie.

```json
{ "condition": "restrained", "effects": ["own-saves-disadvantage"], "saves": ["dex_save"] }
```

**Obrażenia zmieniane przez stan (Capability API 1.133).** `damage` zmienia to, co zadaje posiadacz; `damage-taken` zmienia to, co otrzymuje. Oba przyjmują `flat`, `dice` (i `minus`) albo `times: 0.5 | 2`. Dodatki działają raz na trafienie atakiem, nawet gdy trafienie ma kilka klauzul obrażeń; trafienia krytyczne podwajają dodane kości tak, jak zestaw podwaja inne kości. Rzuty obronne i automatyczne trafienia ich nie dostają, chyba że zmiana ustawia `alsoUnrolled` (Capability API 1.471 lub nowsze). `times` mnoży obrażenia całego trafienia po dodatkach i przed odpornością, zaokrąglając sumę w dół raz dla wszystkich jego klauzul. Dodane wielkości są redukowane przez odporność według własnego `damageType`, a po pominięciu `damageType` według typu trafienia. Dodatki tego samego typu łączą się z tą wielkością przed odpornością.

`attacks` to `weapon`, `spell` lub `any` (domyślnie). Wiersze listy ataków i ataki założonych przedmiotów to broń, podobnie jak jednocelowe rzuty ataku z bloku statystyk; zdolności z katalogu (łącznie z rzucaniem zaklęć przez stworzenia) i użycia przedmiotów to ataki zaklęciami lub inne. `blow: "melee" | "ranged"` działa zgodnie z 1.118, więc broń do rzucania użyta w zasięgu wręcz to atak wręcz. `ability` wskazuje atrybut wybrany do rzutu ataku: atrybut wiersza albo pierwszy najlepszy atrybut oferowany przez przedmiot (łącznie z finezją). Akcja z bloku statystyk go nie ma, chyba że wskazuje własne `ability`, więc zwykła akcja nigdy nie pasuje do ograniczenia atrybutu. `attacks`, `blow` i `ability` zawężają też zmianę `attacks`, a `blow` zmianę `defense` (zob. [Zmiany rzutów ataku](ruleset-mechanics.md#changes-to-attack-rolls)). Inne cele modyfikatorów je odrzucają, a `damageType` przyjmują tylko dwa cele związane z obrażeniami. `fromSource: true` dotyczy `damage-taken`: trafienie musi pochodzić od tego, kto nałożył śledzony stan. Można go też podać przy zmianie `attacks-taken` z `mode` (Capability API 1.502). Nieśledzony stan, poziom lub przedmiot nie ma nakładającego źródła i nie może do niego pasować.

W 5e zadeklaruj te identyfikatory stanów na karcie, a potem umieść te wpisy w `combat.conditions`:

```json
[
  {
    "condition": "divine_favor",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "dice": "1d4", "damageType": "radiant" }]
  },
  {
    "condition": "rage",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "blow": "melee", "ability": "str", "flat": 2 }]
  },
  {
    "condition": "enfeebled",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "ability": "str", "times": 0.5 }]
  },
  {
    "condition": "hunters_mark",
    "modifiers": [{ "to": "damage-taken", "attacks": "weapon", "fromSource": true, "dice": "1d6" }]
  }
]
```

Divine Favor i Rage nakłada się na rzucającego; Ray of Enfeeblement i Hunter's Mark na cel. Hex używa wpisu `damage-taken` znaku z `attacks: "any"` i `damageType: "necrotic"`. Poziomy oraz efekty przedmiotów `worn`, `carried` i `otherwise` wymagań korzystają z tych samych modyfikatorów. Menu ataku liczy tylko własne dodatki i mnożniki posiadacza. Nie uwzględnia obrażeń zależnych od znaku na celu. Podsumowania karty i promptu opisują własne modyfikatory obrażeń posiadacza, a widok bitwy opisuje też przychodzące. Pakiety używające któregokolwiek z tych celów wymagają schemaVersion 2 i capabilityApi 1.133 lub nowszego, także wtedy, gdy przedmiot znajduje się w osobnym pliku katalogu.

**Liczby zmieniane przez stan.** Każdy wpis w `modifiers` wskazuje, co zmienia (`to`) i o ile:
- `defense`: liczba, którą musi osiągnąć atak przeciw posiadaczowi. Stała liczba albo `atLeast` jako dolna granica (zob. [Zmiany testów, obrony i osłony](ruleset-mechanics.md#changes-to-checks-defense-and-cover)).
- `attacks`, `saves`, `checks`: własne rzuty ataku, rzuty obronne i testy przeciwstawne posiadacza. Stała liczba albo `dice` rzucane przy każdym rzucie (`"1d4"`); `minus: true` odejmuje kości zamiast je dodawać.
- `speed`: zasięg ruchu posiadacza we własnej jednostce odległości (`flat`) albo `times` 0.5 lub 2 dla połowy lub podwojenia, stosowane po wszystkich zmianach stałych. Odczytywane tylko na planszy, tak jak `speed-zero`.
- `health-max`: samo `times` 0.5 zmniejsza o połowę maksimum zdrowia posiadacza, z zaokrągleniem w dół i nigdy poniżej 1 (Capability API 1.115). Tor zdrowia z polami nie ma maksimum, które można by zmniejszyć. Zdrowie powyżej zmniejszonego maksimum przepada na początku walki, a leczenie nigdy go nie przekracza.
- `damage`, `damage-taken`: opisane wyżej.
- `attacks-taken`, `checks-taken`, `save-difficulty`: ataki przeciw posiadaczowi i testy, by go znaleźć, w obu przypadkach tylko z `mode`, oraz trudność rzutów obronnych, których wymaga posiadacz, o stałą liczbę. Zob. [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).

Płaski modyfikator może też mieć `kind`, a stan z `value` może zapisać `perValue` zamiast `flat` (także we wpisie `budgets`). Oba klucze to Capability API 1.860: zob. [Stany z wartością](#conditions-with-a-value).

Modyfikator `checks` może wskazywać własne `skills`, a modyfikator `saves` własne `saves`, które zawężają go zamiast zawężenia stanu. Każdy może rzucać dwa razy przez `mode: "advantage"` lub `"disadvantage"`, liczone razem z efektami o tej samej nazwie i znoszące się tak jak one, z liczbą obok albo bez niej; jeden stan może więc jednocześnie utrudniać Sneak i ułatwiać Climb. Te trzy klucze wymagają Capability API 1.53. Zmiana `attacks` też przyjmuje `mode` (Capability API 1.247).

```json
{ "condition": "muddy", "modifiers": [{ "to": "checks", "skills": ["sneak"], "mode": "disadvantage" }] }
```

Stała liczba zawiera swój znak (dodatni lub ujemny), a 0 jest odrzucane. Każdy modyfikator jest pokazywany w dzienniku obok zmienionego rzutu, z nazwą stanu ("12 + 5 + 3 (Blessed) = 20"), a szansa trafienia i szansa wygranej w menu go uwzględniają. Stany kumulują się ze sobą; ten sam stan nałożony dwa razy to nadal jeden stan.

```json
"conditions": [
  { "condition": "blessed", "modifiers": [{ "to": "attacks", "dice": "1d4" }, { "to": "saves", "dice": "1d4" }] },
  { "condition": "shielded", "modifiers": [{ "to": "defense", "flat": 5 }] },
  { "condition": "slowed", "modifiers": [{ "to": "speed", "times": 0.5 }, { "to": "defense", "flat": -2 }] }
]
```

<a id="levels-that-count-as-conditions"></a>
### Poziomy liczone jako stany

- `levels`: opcjonalne. Poziomy bieżącego toru liczone jako stany, gdy tor jest dostatecznie wysoko; tak wyraża się stan pogarszający się stopniowo, np. wyczerpanie. Każdy wpis wskazuje zwykły `track` (nie tor ran), poziom `at`, od którego działa, i jego działanie, z tymi samymi `effects`, `modifiers`, `failsSaves`, `saves` i `skills` co stan. Liczy się każdy osiągnięty przez tor poziom, więc sumują się w miarę wzrostu toru. Poziom nie ma źródła i kończy się tylko wtedy, gdy spada odczytywana przez niego wartość, więc `half-move-to-stand`, `ends-on-damage`, `cannot-target-source`, `cannot-target-source-side` i `cannot-approach-source` są w nim odrzucane. Tory ma tylko walczący z kartą. Dziennik nazywa poziom torem i numerem ("- 1 (Heat 3)").

  Zamiast `track` poziom może odczytywać wartość `derived` (Capability API 1.54), obliczaną z bieżącym stanem i przedmiotami postaci, więc nikt nie musi niczego zaznaczać: Ember Roads spowalnia każdego, kto niesie 10 lub więcej jednostek objętości.

  ```json
  {
    "derived": "bulk_carried",
    "at": 10,
    "modifiers": [
      { "to": "speed", "flat": -2 },
      { "to": "checks", "skills": ["sneak"], "flat": -1 }
    ]
  }
  ```

  Próg różny dla każdej postaci ("więcej niż pięciokrotność Strength") to wartość pochodna, która go odejmuje: `scale` przez -1 daje część do odjęcia, a `sum` obu wartości jest tym, co odczytuje poziom.

  ```json
  "levels": [
    { "track": "exhaustion", "at": 1, "effects": ["own-checks-disadvantage"] },
    { "track": "exhaustion", "at": 2, "modifiers": [{ "to": "speed", "times": 0.5 }] },
    { "track": "exhaustion", "at": 3, "effects": ["own-attacks-disadvantage", "own-saves-disadvantage"] },
    { "track": "exhaustion", "at": 4, "modifiers": [{ "to": "health-max", "times": 0.5 }] },
    { "track": "exhaustion", "at": 5, "effects": ["speed-zero"] },
    { "track": "exhaustion", "at": 6, "defeats": true }
  ]
  ```

  `"defeats": true` od razu na początku walki, zanim ktokolwiek się ruszy, eliminuje posiadacza z walki na dobre (Capability API 1.115). Engine stosuje `defeats` i utratę zdrowia przy zmniejszeniu maksimum o połowę tylko raz, na początku walki; każdy inny poziom jest odczytywany zawsze wtedy, gdy odczytywana jest zmieniana przez niego liczba.

  Przeciwnicy także mają tory (Capability API 1.115). Przeciwnik bez karty zaczyna z przekazanymi mu `tracks`, według identyfikatorów twoich torów: stworzenie proponowane przez Mistrza Gry może je wskazywać (`"tracks": { "exhaustion": 2 }`), podobnie jak przeciwnik z bestiariusza wprowadzony do walki. `conditionImmunities` stworzenia może wskazywać tor odczytywany przez poziom, a wtedy żaden z poziomów tego toru go nie dotyczy, z kartą czy bez: nieumarli i konstrukty z 5e, niewrażliwi na wyczerpanie.

  Modyfikatory, poziomy i efekty testów wymagają Capability API 1.45.

<a id="contests-dying-damage-and-threat"></a>
### Testy przeciwstawne, umieranie, obrażenia i zagrożenie

- `checks` i `contests`: opcjonalne. Co odczytuje test przeciwstawny i jakie testy przeciwstawne może rozpocząć każdy uczestnik walki: chwytanie, pchnięcie, uwolnienie się. Zobacz niżej Testy przeciwstawne. Capability API 1.43.
- `concentration`: opcjonalne. Bieżące pole `text` zapisujące podtrzymywany efekt, `save` wymuszany obrażeniami, minimalna trudność (`floor`) i `fromDamage`, czyli część otrzymanych obrażeń wyznaczająca trudność, gdy jest wyższa niż `floor`. Uruchomienie drugiej zdolności wymagającej koncentracji kończy pierwszą. Nieudany rzut obronny kończy koncentrację i usuwa podtrzymywane przez nią stany.
- `dying`: opcjonalne, o `kind: "saves"` albo `kind: "value"`. Przy `"saves"` są to dwa tory liczące rzuty (wymaganą liczbę określa maksimum każdego toru), `dice`, `succeedAt`, działanie skrajnych wyników (`naturals.max`: `revive-1` lub `success`; `naturals.min`: `one-failure` lub `two-failures`), koszt obrażeń po powaleniu (`damageWhileDown`, `criticalWhileDown`) oraz `condition` powalonej postaci. Bez tego bloku postać z zerem jest powalona, a leczenie przywraca ją do walki.
  Przy `kind: "value"` reguła jest zamiast tego jednym licznikiem, który rośnie i maleje; zobacz niżej Umieranie jako jeden licznik. Capability API 1.875.
- `damageTypes`: opcjonalne. Typy twojego systemu, dopasowywane bez uwzględniania wielkości liter.
- `damageKinds`: wymagane, gdy `health` wskazuje tor ran, a odrzucane, gdy wskazuje pulę lub zwykły tor, ponieważ tylko znaczniki na torze ran zapisują rodzaj obrażeń (zob. [Tory ran](ruleset-sheets.md#wound-tracks-health-that-is-a-track-not-a-number)). Określa, który z `kinds` toru zaznacza cios i ile pól wypełnia. `default` jest rodzajem dla wszystkiego bez mapowania, w tym ciosu bez typu, a `byType` mapuje twoje `damageTypes` na rodzaje; klucze, jak same typy, są dopasowywane bez wielkości liter, więc `"Fire"` i `"fire"` są jednym kluczem i podanie obu jest odrzucane. `marks` nie ma wartości domyślnej, ponieważ obie opcje działają przeciwnie. Użyj `"per-point"`, jeśli rzut obrażeń liczy poziomy zdrowia: trafienie za 3 zaznacza trzy pola, więc warto zmniejszać obrażenia. Użyj `"per-blow"`, jeśli cios albo trafia, albo chybia: trafienie zaznacza jedno pole niezależnie od liczby obrażeń. W tym trybie cios z kilkoma składnikami obrażeń nadal zaznacza jedno pole, używając najcięższego rodzaju, który trafił. Zawsze zadeklaruj, której opcji używa twój system. `{ "default": "bashing", "byType": { "fire": "aggravated" }, "marks": "per-point" }`.
- `pool`: wymagane przy `dice-pool`, odrzucane przy pozostałych dwóch rodzajach. Zobacz Walka rzucana pulami.
- `spendLimits`: opcjonalne. Ile z bieżącej puli jeden walczący może wydać na `turn` lub na `round` w walce dowolnego rodzaju: `[{ "pool": "blood", "max": { "derived": "blood_per_turn" }, "per": "turn" }]`. `max` jest odczytywane raz, na początku walki. Koszt przekraczający pozostałą część limitu jest niemożliwy do opłacenia, więc znika z menu, niezależnie od zawartości puli. Limit na turę odnawia się na początku własnej tury posiadacza, a limit na rundę na początku rundy. Przeciwnik zapisany zwykłymi liczbami za nic nie płaci z karty, więc limit nigdy go nie wiąże; przeciwnik zapisany jako karta płaci z własnych pul i podlega limitowi jak każdy inny. Capability API 1.47.
- `threat`: opcjonalne, wymagane przez bestiariusz. `tiers` to skala wyboru przeciwnika: identyfikator, etykieta, przedział `health`, `defense`, `toHit`, przedział `damagePerRound` i `saveDifficulty`. Każde dostarczane stworzenie wskazuje jeden z tych poziomów, a nienapisany wcześniej przeciwnik zostaje dopasowany do poziomu żądanego przez Mistrza Gry, więc nikt nie wypada poza skalę. Przedział `damagePerRound` oznacza działanie stworzenia na JEDEN cel w rundzie, łącznie z całą sekwencją. Poziom może zawierać `worth`, czyli wartość stworzenia tego poziomu w budżecie spotkania (punkty doświadczenia według stopnia wyzwania w 5e), a `threat` może zawierać `budget`, czyli dopuszczalną wartość walki dla drużyny, która do niej przystępuje (Capability API 1.803):
  - `level`: pola liczbowe, których suma jest poziomem członka drużyny (5e: po jednym na klasę).
  - `steps`: kroki trudności, od najniższego, każdy w postaci `{ "id", "label" }`.
  - `byLevel`: `[{ "level": 5, "worth": [500, 750, 1100] }]`, po jednej wartości na krok trudności dla jednego członka drużyny na danym poziomie lub wyższym, poziomy w kolejności rosnącej.
  - `crowd`: opcjonalne, `[{ "from": 2, "times": 1.5 }]`, mnożnik wartości przeciwników stosowany, gdy ich liczba osiągnie wskazaną wartość; `smallParty` i `largeParty` powodują odczyt wiersza wyżej dla drużyny mniejszej niż pierwszy próg i wiersza niżej dla drużyny większej niż drugi próg (mnożniki z 5e 2014). Pomiń dla budżetu z SRD 5.2, który sumuje wartości bez zmian.
  - `forGame`: opcjonalne, krok, na którym rozgrywana jest walka na każdym poziomie trudności gry (`casual`, `normal`, `hard`, `brutal`). Jeśli go nie podasz, poziomy trudności korzystają z kolejnych kroków, a każdy poziom wykraczający poza ostatni krok korzysta z ostatniego.
  - `floor`: opcjonalne, od 0,1 do 1 (Capability API 1.879), minimalna część budżetu, którą powinna osiągać wartość walki. Jeśli wymyślona walka jest warta mniej, aplikacja podnosi poziom wymyślonych przeciwników po jednym, zaczynając od najniższego, aż walka osiągnie tę część budżetu albo żadne podniesienie poziomu nie zmieści się w budżecie. Stworzenia z bestiariusza nigdy nie mają podnoszonego poziomu.

  Mistrz gry otrzymuje wartość każdego poziomu i budżet drużyny przed napisaniem walki. Wymyślona przez niego walka o wyższej wartości zostaje osłabiona: wymyślony przeciwnik o największej wartości spada o poziom, i tak wielokrotnie, aż walka zmieści się w budżecie; walka z bossem może sięgać następnego kroku trudności. Stworzenie z bestiariusza i stworzenie powracające z wcześniejszej walki są liczone bez zmian, a Engine nie zmienia walki napisanej przez autora historii. Informacja o tym, co osłabiono, pojawia się w korektach walki.

<a id="keys-explained-elsewhere"></a>
### Klucze opisane w innych sekcjach

Klucze opisane dalej na tej stronie: `symbols` (Walka rzucana kośćmi symbolicznymi), `damage` (Minimalne kości obrażeń), `daze` (Trafienie, które oszałamia), `creatureTypes` i `sizes` (Stworzenia), `styles`, `distance`, `ranged`, `cover`, `elevation` i `opportunity` (Pozycje) oraz `signatureAtTurnStart` (Okna). `hiding` i `readying` opisano wyżej przy `standard`.

Klucze opisane na innych stronach:

- `roundSeconds`: ile sekund czasu gry trwa jedna runda, od 1 do 3 600 (5e: 6). Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `display`: jak ekran walki pokazuje twój system: krótka nazwa kolumny obrony, ukrywanie tej kolumny oraz pule karty pokazywane pod turą. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `offHand`: budżet, z którego opłacany jest drugi atak bronią w drugiej ręce, oraz to, czy jego obrażenia zachowują dodatni modyfikator atrybutu. Bez tego nie ma ataków drugą ręką. Zobacz [Przedmioty zestawu zasad](ruleset-items.md).
- `sheetHides`: kolumny list karty, których słowa dodają odporności, podatności, niewrażliwości lub niewrażliwości na stany. Zobacz [Przedmioty zestawu zasad](ruleset-items.md).
- `poses`: które stany bieżące przedstawiają posiadacza podczas skradania się i które zdolności są rzucane przez modlitwę. Odczytywane tylko przez grafikę i oznaczenia walki. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `mounts`: jazda na chętnym stworzeniu z tej samej strony. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `underwater`: walka pod wodą i wstrzymywanie oddechu. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `jumping`: skoki w dal i wzwyż. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `languages`: które wiersze list karty wskazują języki postaci. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `senses`: zmysły działające tam, gdzie oczy nie wystarczają, takie jak widzenie w ciemności, ślepowidzenie i prawdziwe widzenie, do 12. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `sight`: jak bycie niewidzianym wpływa na ataki, który zmysł jest wzrokiem oraz jak ciemność i światło działają w walce. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `components`: czego może wymagać użycie czegoś, na przykład komponentów werbalnych, somatycznych i materialnych w 5e, do 8. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `casting`: ile zaklęć może pomieścić tura, na przykład reguła zaklęcia rzucanego akcją dodatkową w 5e. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `behavior`: jak każdy walczący prowadzony przez Engine zachowuje się w walce (temperament, rola, cele i inne), chyba że jego typ stworzenia lub blok statystyk stanowi inaczej. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `minds`: jak inteligentna jest taktyka Engine dla prowadzonego przez niego walczącego, odczytywane z wartości jednego z jego atrybutów w maksymalnie pięciu poziomach. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).
- `morale`: kiedy walczący prowadzony przez Engine traci ducha walki i czy ucieka, czy się poddaje. Zobacz [Mechanika wpisów zestawu zasad](ruleset-mechanics.md).

<a id="attacks-and-damage"></a>
## Ataki i obrażenia

Tak atak, zaklęcie lub użycie wybrane z menu staje się rzutem i wielkością efektu.

<a id="what-a-fight-reads-from-mechanics"></a>
### Co walka odczytuje z `mechanics`

`kind` określa, czy `amount` to obrażenia czy leczenie; wszystko oznaczone `reaction` jest pomijane w menu, podobnie jak wpis `utility`, chyba że zmienia możliwości samej tury (zob. niżej). `attackRoll` wymusza rzut przeciw obronie celu z `toHit` listy; `autoHit` całkowicie go pomija. `save` wykonuje własny rzut obronny celu przeciw `saveDifficulty` listy, a `onSuccess` określa, czy sukces pozostawia połowę, czy nic. `targetCount` określa dozwoloną liczbę celów. Zdolność bez rzutu ataku (obszar, przeciw któremu wszyscy się bronią, lub coś, co trafia automatycznie) rzuca kośćmi RAZ dla wszystkich, a zdolność rzucająca na trafienie każdego celu rzuca obrażenia ponownie przy każdym trafieniu. `applies` nakłada stany na objęte cele, każdy z `duration`: `instant` lub `until-dispelled` (bez własnego czasu trwania: pozostaje, dopóki coś go nie usunie), `until-save` (wymaga obok `saveEnds`), `this-action` (mija po zakończeniu akcji, na którą odpowiada) lub `{ "rounds": n }`, oraz opcjonalnym `saveEnds` wskazującym rzut obronny i powtarzanie przy `turn-end` lub `turn-start` (albo przy `damaged`, `action`, `source-turn-start` lub `days`; zob. [Co je kończy](ruleset-mechanics.md#what-ends-them)). Rundy odliczają własne tury posiadacza w chwili zakończenia każdej z nich; `{ "rounds": 1, "at": "turn-start" }` odlicza je na początku każdej, co wyraża "do początku twojej następnej tury". `"of": "source"` (Capability API 1.119) odlicza zamiast tego tury tego, kto nałożył stan, zaczynając od jego następnej, co wyraża "do końca twojej następnej tury" w odniesieniu do kogoś innego. `{ "duration": { "rounds": 1, "of": "source" }, "endsAfter": "attacked" }` z Guiding Bolt daje ułatwienie następnemu rzutowi ataku przeciw celowi przed końcem następnej tury rzucającego. Jeśli źródło opuści walkę, rundy liczą się we własnych turach posiadacza. `delays` stanu bojowego (Capability API 1.120) może opóźniać akcje posiadacza. Gdy posiadacz używa akcji z jednego z jego `catalogs`, opłaconej jego `budget`, Engine rzuca kością o `chance.sides` ściankach. Wynik `chance.atLeast` lub wyższy opóźnia akcję. Na początku następnej tury posiadacza akcja zostaje dokończona przy użyciu budżetu tej tury i rozstrzygnięta normalnie, łącznie z reakcjami na nią. Jeśli posiadacz nie może działać lub nie ma nic z tego budżetu, akcja przepada. Pierwotny koszt w obu przypadkach pozostaje zużyty. Slow z 5e to `"delays": { "catalogs": ["spells"], "budget": "action", "chance": { "sides": 20, "atLeast": 11 } }`. `endsAfter` zdejmuje stan po pierwszym `own-attack` (następnym rzucie ataku posiadacza), `own-hit` (następnym trafieniu posiadacza bronią, Capability API 1.503), `attacked` (następnym rzucie ataku wykonanym przeciw posiadaczowi), `attacked-by-source` (następnym rzucie wykonanym przez tego, kto nałożył stan, Capability API 1.502) lub `own-save` (następnym rzucie obronnym posiadacza), nawet jeśli pozostały jeszcze rundy, więc `{ "duration": { "rounds": 1 }, "endsAfter": "own-attack" }` oznacza "przy jego następnym ataku przed końcem jego następnej tury". Stan trwający jeden atak trwa przez cały atak, łącznie z obrażeniami, a nowy stan nałożony przez ten sam cios zostaje. Oba wymagają Capability API 1.45. `temporary` przyznaje tymczasowe punkty puli zdrowia; nie kumulują się – pozostaje większy bufor. `scales` zwiększa wielkość o dodatkowe KOŚCI z tabeli dla odczytanej wartości. `cost` jest płacony przez własne polecenie `use` karty, a `budget` zmienia budżet zużywany przez wpis.

`plus` dodaje do tego samego trafienia do trzech DODATKOWYCH wartości obrażeń, obok `amount`. Każda ma osobny rzut i własny typ obrażeń ("and 2d6 fire"). Składnik ma postać `{ "dice": "2d6", "flat": 1, "type": "fire" }` i może mieć własny `save`, `{ "save": "con_save", "difficulty": 13, "onSuccess": "none" | "half" }`, który CEL wykonuje, nawet jeśli akcja wymagała już innego rzutu obronnego. Przy sukcesie `none` usuwa wszystkie obrażenia tego składnika, a `half` zmniejsza je o połowę. Reszta ciosu pozostaje niezmieniona. Bez `difficulty` używa liczby własnego rzutu obronnego akcji, a następnie `saveDifficulty` listy. Trafienie krytyczne podwaja kości każdego składnika według tej samej zasady co pierwszą wielkość; składnik bez `type` zadaje ten sam rodzaj obrażeń co cios, a cały cios nadal oznacza JEDEN test koncentracji z sumą obrażeń i jeden test powalenia. Składnik wymaga `amount`, do którego można go dodać; `heal` nie może mieć takich składników.

```json
{
  "kind": "attack",
  "attackRoll": true,
  "amount": { "dice": "1d8" },
  "damageType": "piercing",
  "plus": [{ "dice": "2d6", "type": "fire" }]
}
```

Trzy klucze określają wpływ wpisu na ekonomię samej tury; wpis `utility` deklarujący którykolwiek z nich jest oferowany zamiast pomijany:

- `free`: nie zużywa żadnego budżetu. Nadal płaci wskazany `cost` i nie może jednocześnie wskazywać `budget`.
- `gives`: `[{ "budget": "action", "count": 1 }]`, do czterech. W chwili użycia zwiększa te budżety, ograniczając ich wynik do pojemności tury powiększonej o przyznany dodatek, więc niczego nie można zachować na późniejszą turę.
- `standard`: `{ "actions": ["dash", "disengage", "hide"], "budget": "bonus" }`. Posiadacz może wykonywać te akcje standardowe za TEN budżet. Są oferowane obok zwykłych jako `standard:<id>@<budget>`, a sam wpis nie pojawia się w menu, gdy jest wyłącznie tym uprawnieniem, ponieważ uprawnienia się nie wykonuje.

Jeszcze dwa klucze mówią, ile kosztuje atak albo użycie (Capability API 1.856). Występują na każdym wpisie branym z menu i w `use` przedmiotu:

- `actions`: liczba całkowita od 1 do 10, ile ze swojego budżetu zużywa jedno użycie. Jeden, gdy ją pominiesz. Cała cena pochodzi z jednego budżetu: własnego wpisu (jego `budget` albo budżetu jego listy) lub jednego budżetu, który oferuje dla niego `grants` stanu. Dodatkowe akcje, które stan dodaje do własnego budżetu wpisu, liczą się do ceny. Przyznany budżet jest osobny i nigdy nie jest dodawany do własnego budżetu wpisu, więc dwa zostawione na jednym i jeden na drugim nie płacą za użycie kosztujące trzy. Użycie jest oferowane tylko wtedy, gdy jeden budżet mieści całą cenę. Nie można go zapisać obok `free`, przy wpisie, który tylko daje uprawnienie `standard` albo `hiding`, bo nikt go nie wykonuje, ani obok `rescue`, które nie nazywa `budget`, bo żaden budżet nie opłacałby tego użycia. Własna liczba wpisu ma pierwszeństwo przed kolumną `actions` listy.
- `lighter: true`: atak wykonany tym wpisem przyjmuje kroki `lighter` z `combat.attackRoll.multipleAttack` zamiast zwykłych. Jest odrzucany, chyba że te kroki są zapisane. `attack` przedmiotu przyjmuje ten sam klucz.

Zobacz [Późniejsze ataki i akcje kosztujące więcej](#later-attacks-and-actions-that-cost-more).

Wpis `kind: "rider"` jest PASYWNY: nikt go nie wykonuje, nigdy nie ma go w menu i automatycznie dodaje kolejny składnik obrażeń do pierwszego kwalifikującego się trafienia w danym okresie. Zawiera `rider` i nic innego, co można wykonywać:

```json
{
  "kind": "rider",
  "rider": {
    "on": "hit",
    "sources": ["attacks"],
    "requires": { "column": "finesse" },
    "when": ["advantage", "ally-adjacent-no-disadvantage"],
    "oncePer": "turn",
    "amount": { "dice": "1d6" }
  },
  "scales": {
    "from": { "field": "level" },
    "table": [
      [1, 0],
      [3, 1]
    ]
  }
}
```

`sources` wskazuje listy ataków, do których stosuje się efekt dodatkowy, a `requires` wskazuje kolumnę ich wierszy, która musi mieć wartość prawdziwą. Pozwala to ograniczyć efekt do określonych broni bez rozpoznawania ich przez Engine. Jeśli pominiesz oba klucze, efekt stosuje się do każdego trafienia posiadacza. Broń trzymana z torby nie jest wierszem, więc `weapons` (Capability API 1.70) wskazuje także tagi przedmiotów, przy których efekt działa: `"weapons": { "tags": ["finesse", "ranged"] }` działa przy trafieniu trzymaną bronią z którymkolwiek z tych tagów, łącznie z uderzeniem drugą ręką. Wskazanie tylko `weapons` nie działa przy żadnym wierszu, a wskazanie tylko wierszy nie działa przy żadnej trzymanej broni. `when` oznacza DOWOLNY z warunków: `advantage` to ostateczna przewaga rzutu ataku, a `ally-adjacent` to stojący sojusznik atakującego zdolny do działania, oddalony od celu o najwyżej jedno pole na planszy lub znajdujący się gdziekolwiek bez planszy. `ally-adjacent-no-disadvantage` (Capability API 1.126) dodatkowo wymaga, aby ostateczny rzut nie był z utrudnieniem po wzajemnym zniesieniu ułatwienia i utrudnienia; przykład powyżej używa go dla Sneak Attack. `target-hurt` (Capability API 1.393) to cel poniżej pełnego zdrowia, a `target-surprised` i `target-not-yet-acted` (Capability API 1.544) to cel zaskoczony i cel, który nie miał jeszcze tury. `oncePer` to `turn` (odnawia się na początku każdej tury, więc uderzenie podczas cudzego działania również może go otrzymać), `round` albo `own-turn` (tylko w turze posiadacza, Capability API 1.393). `amount` rośnie zgodnie z własnym `scales` wpisu, a `type` określa rodzaj obrażeń, domyślnie taki jak ciosu.

<a id="how-rolls-are-resolved"></a>
## Jak rozstrzygane są rzuty

Te sekcje opisują odczytywanie rzutu według stopni sukcesu, liczby sukcesów lub symboli.

<a id="four-degrees-of-success"></a>
### Cztery stopnie sukcesu

Niektóre systemy odczytują atak albo rzut obronny jako jeden z czterech wyników: krytyczny sukces, sukces, porażkę albo krytyczną porażkę. Ustaw `attackRoll.outcomes` na `"resolution"`, a walka odczyta przedziały zadeklarowane w `resolution.outcomes` zamiast zwykłego trafienia lub chybienia. Samo zadeklarowanie przedziałów nie wystarczy: bez tego przełącznika walka rzuca i porównuje jak zawsze. Wymaga Capability API 1.855.

Ustawienie ma pięć wymagań, a zestaw zasad jest bez nich odrzucany:

- `resolution.kind` ma wartość `"dice-sum"`, bo tylko sumowany rzut ma margines względem obrony albo trudności.
- `resolution.outcomes` jest zadeklarowane i odczytywane `by: "margin"`, czyli o ile rzut przekroczył obronę albo trudność.
- `attackRoll.dice` to pojedyncza kość.
- `attackRoll.naturals` ma `none` zarówno dla `max`, jak i `min`. Zamiast tego pozwól przedziałom przesuwać się po wyniku naturalnym, przez `resolution.outcomes.naturals: "shift"`.
- Nie ma `criticalFrom`.

Każdy przedział odczytuje się po jego flagach, a nie po nazwie:

| Przedział | Atak jest | Podstawowy rzut obronny przyjmuje |
| --- | --- | --- |
| Krytyczny sukces | trafieniem krytycznym | brak obrażeń |
| Sukces | trafieniem | połowę, zaokrągloną w dół |
| Porażka | chybieniem | całość |
| Krytyczna porażka | chybieniem | podwójne obrażenia |

Walka z rzutem obronnym używa tej samej kości co atak (`attackRoll.dice`), więc te same przedziały odczytują także rzuty obronne. Wynik rzutu obronnego wynika z jego przedziału, więc każda reguła, która pyta, czy rzut obronny się udał, widzi odpowiedź przedziału. Legendary Resistance zamienia porażkę w zwykły sukces, więc podstawowy rzut obronny przyjmuje połowę. Evasion nie przyjmuje niczego przy żadnym sukcesie, a połowę przy każdej porażce. `failedBy` rzutu obronnego nadal odczytuje liczbowy margines, nie przedział, więc naturalna 20, która podnosi porażkę do przedziału sukcesu, nie zmienia tego, o ile rzutowi zabrakło. Modyfikatory obrażeń pochodzące od stanów działają po podstawowym udziale, tak jak działają po `half`.

`onSuccess: "basic"` to kolejna wartość rzutu obronnego. Występuje obok `none`, `half` i `negates` w `save` akcji lub wpisu oraz obok `none` i `half` we własnym rzucie obronnym klauzuli `plus`. Jest odrzucana, chyba że `attackRoll.outcomes` ma wartość `"resolution"`.

`critical: "double-total"` zadaje dwa razy tyle, co wypadło w rzucie ciosu, kości i stały składnik razem, dla pierwszej wielkości i każdej klauzuli `plus`. Podwaja sumę po skalowaniu, podczas gdy `double-dice` rzuca ponownie tylko kośćmi i zostawia stały składnik bez zmian. Własne modyfikatory obrażeń atakującego podwajają się razem z nią, zarówno dodatnie, jak i ujemne, ale redukcje obrażeń celu już nie. Klauzula, która istnieje tylko przy trafieniu krytycznym, nie jest podwajana ponownie. Działa z ustawieniem `outcomes` i bez niego.

Zdarzenie ataku nazywa przedział końcowego wyniku, a dziennik walki wypisuje ten przedział zamiast "hit", "miss" albo "critical". Gdy efekt zmienia wynik po rzucie, tak jak Adamantine zamieniający trafienie krytyczne w trafienie, zdarzenie nazywa przedział zestawu zasad dla nowego wyniku albo żaden przedział, jeśli żaden do niego nie pasuje. `outcome` zdarzenia nadal ma wartość `hit`, `miss` albo `critical`.

Zdarzenie rzutu obronnego nazywa przedział, w którym wylądował jego rzut. Gdy Legendary Resistance zamienia nieudany rzut obronny w sukces, zdarzenie rzutu obronnego zachowuje swój wylosowany przedział, a w dzienniku następuje po nim wiersz Legendary Resistance.

Testy przeciwstawne odczytują te same przedziały. Test z `defenderDc`, `onCriticalWin` albo `onCriticalLoss` odczytuje swój margines nad tą liczbą przez te przedziały: krytyczny sukces może zrobić więcej niż sukces, a krytyczna porażka może nałożyć stan na działającego. Zob. [Rzut przeciw własnej trudności celu](#rolled-against-the-targets-own-dc).

To stopnie sukcesu z zasad 2e Remaster, w których naturalna 20 albo naturalna 1 przesuwa wynik o jeden przedział:

```json
"resolution": {
  "kind": "dice-sum",
  "dice": { "count": 1, "sides": 20 },
  "outcomes": {
    "by": "margin",
    "naturals": "shift",
    "tiers": [
      { "id": "critical_success", "label": "Critical success", "atLeast": 10, "success": true, "critical": true },
      { "id": "success", "label": "Success", "atLeast": 0, "success": true },
      { "id": "failure", "label": "Failure", "atLeast": -9 },
      { "id": "critical_failure", "label": "Critical failure", "critical": true }
    ]
  }
},
"combat": {
  "kind": "attack-vs-defense",
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "naturals": { "max": "none", "min": "none" },
    "critical": "double-total",
    "outcomes": "resolution"
  }
}
```

Rzut obronny zapisany jako `{ "save": "reflex", "difficulty": 20, "onSuccess": "basic" }` nie przyjmuje wtedy niczego przy krytycznym sukcesie, połowę przy sukcesie, całość przy porażce, a przy krytycznej porażce podwójne obrażenia. To, co przedział nakłada na cel, na przykład stan o jednej wartości przy porażce i o wyższej przy krytycznej porażce, zapisuje się przez `on` (zob. [Stany z wartością](#conditions-with-a-value)).

<a id="a-fight-thrown-in-pools-dice-pool"></a>
### Walka rzucana pulami: `dice-pool`

Zestaw `dice-pool` liczy sukcesy zamiast sumować kości, a jego walki też mogą tak działać. `"kind": "dice-pool"` wymaga, aby `resolution.kind` miało wartość `"dice-pool"`, i odczytuje kartę tak, jak już robią to twoje testy puli: **każda liczba dodawana przez rzut to liczba kości, a każda liczba, którą rzut musi osiągnąć, to liczba sukcesów.** Używasz tych samych kluczy co w innych walkach:

- Liczba trafienia (wiersza ataku, `toHit` listy zdolności, akcji stworzenia) to pula rzucana przez atak. Kość, próg, który musi osiągnąć kość, oraz wyniki, przy których kości liczą się podwójnie, eksplodują, anulują sukcesy i dają krytyczną porażkę, pochodzą z twojego `resolution`. Tor ran wskazany w `resolution.penaltyFrom` odejmuje swoją karę od puli, tak jak w teście.
- `defense` to liczba sukcesów wymagana przez atak, nigdy mniejsza niż jeden. Dodaje się do niej modyfikator `defense` ze stanu oraz osłonę (`cover.bonus` lub `cover.threeQuarters`).
- Każdy sukces ponad wymagane dodaje jedną kość obrażeń. Krytyczna porażka zawsze chybia. Nie ma trafień krytycznych. Mocne trafienie otrzymuje zamiast tego dodatkowe kości obrażeń.
- Liczba rzutu obronnego to jego pula, a trudność to wymagane sukcesy. Test przeciwstawny rzuca test każdej strony jako pulę i wygrywa strona z większą liczbą sukcesów.
- Modyfikator ataków, rzutów obronnych lub testów ze stanu to dodawane lub odejmowane kości, więc jest liczbą `flat`: modyfikator rzucany (`dice`) jest odrzucany.
- Obrażenia rzuca się kością twojego zestawu zasad. `dice` wielkości (stworzenia lub wpisu) określa liczbę kości i musi używać twojej kości, a część `flat` to automatyczne sukcesy, których się nie rzuca. Z kolumny kości obrażeń wiersza ataku odczytuje się liczbę kości, `damage.ability` dodaje wartość tego atrybutu jako kości, a `damage.bonus` dodaje automatyczne sukcesy. `perCostStep` i `scales` dodają kości, jak zawsze. Leczenie i punkty tymczasowe to ilości sumowane jak wcześniej.
- Inicjatywa jest sumą (`initiative.dice` i `modifier`) albo pulą, jeśli o nią poprosisz (`initiative.pool`, niżej), a reguła umierania zachowuje własne kości.

Blok `pool` określa pozostałe rzuty w walce pulami:

```json
"pool": {
  "advantage": true,
  "damageTarget": 6,
  "soak": { "roll": true, "byKind": { "knock": { "abilityMod": "sinew" } } }
}
```

- `advantage`: czy rzut z ułatwieniem lub utrudnieniem jest wykonywany dwa razy. Przy ułatwieniu zachowuje się wynik z większą liczbą sukcesów (krytyczna porażka liczy się jako mniej niż każdy rzut bez krytycznej porażki). Bez tego walka rzuca raz, niezależnie od stanu.
- `damageTarget`: próg pojedynczej kości dla kości obrażeń i pochłaniania. Po pominięciu – domyślny próg twojego rozstrzygania. Te kości liczą raz każdy wynik równy progowi lub wyższy i nic poza tym: nic się na nich nie podwaja, nie eksploduje, nie anuluje ani nie daje krytycznej porażki.
- `soak`: co cel odejmuje od obrażeń trafienia, według rodzaju obrażeń. `all` to odwołanie do wartości dla dowolnego rodzaju, a `byKind` – po jednym dla każdego rodzaju twojego toru zdrowia, z pierwszeństwem przed `all` dla swojego rodzaju; rodzaj niewskazany przez żadne z nich nie jest pochłaniany. Przy `"roll": true` cel rzuca tyloma kośćmi przeciw progowi obrażeń, a każdy sukces odejmuje jeden punkt obrażeń. Przy `"roll": false` liczba jest odejmowana od kości obrażeń przed rzutem, więc nigdy nie dotyka automatycznych sukcesów, które pochłanianie rzucane odejmuje jak wszystkie inne. Obrażenia nigdy nie spadają poniżej 0, a cel nie wykonuje rzutu na pochłanianie ciosu, który nie zadał obrażeń. Stworzenie podaje własne liczby jako `soak: { "all": 1, "byKind": { "knock": 3 } }`, co wymaga `soak` w bloku, określającego sposób pochłaniania. Odporność, podatność, niewrażliwość i `resist-all` działają po pochłonięciu, na to, co zostało.
- `hardness`: odwołanie do wartości twardości walczącego, gdy inicjatywa jest liczbą przesuwaną atakami. Zobacz [Pancerz i efekty założonych przedmiotów w walce](ruleset-items.md#armor-and-worn-effects-in-a-fight).

Engine rzuca obrażenia osobno dla każdego celu, ponieważ każdy cel ma własne dodatkowe sukcesy i własne pochłanianie. Drugi składnik ciosu i efekt dodatkowy to osobne pule obrażeń własnego rodzaju, bez dodatkowych kości z trafienia. Menu prognozuje pulę dokładnie: szansę osiągnięcia wymaganych sukcesów i oczekiwane obrażenia po pochłanianiu pierwszego celu.

Tak zapisano Gravewatch: jego strażnicy rzucają cechą i umiejętnością zawodową, pochłaniają stłuczenia przez Sinew, a rozdarć wcale, mogą wydać jeden punkt Resolve na turę i rzucają inicjatywą ponownie w każdej rundzie.

**Deklarowanie w odwrotnej kolejności nie jest zaimplementowane.** W niektórych systemach wszyscy deklarują akcje, zanim ktokolwiek zacznie działać, od najwolniejszego. W walce, w której każdy walczący wybiera jedną akcję, gdy nadchodzi jego tura, wcześniejsza deklaracja nie zmienia niczego, co odczytuje jakakolwiek reguła, więc nie ma do tego klucza.

<a id="minimum-damage-dice"></a>
#### Minimalne kości obrażeń

Walka pulami może zapewnić minimalną liczbę kości obrażeń nawet przeciw silnemu pochłanianiu, tak jak **Overwhelming** z Exalted:

```json
"damage": { "minimum": { "derived": "overwhelming" } }
```

To jest `combat.damage.minimum`, odwołanie do wartości odczytywane z bieżącej karty **atakującego**. Gdy statyczne pochłanianie odejmie kości od pierwszej puli obrażeń trafienia, pula jest podnoszona co najmniej do tej liczby. Minimum oznacza liczbę kości, a nie automatycznych sukcesów, więc każda z tych kości nadal może zawieść. Jest zaokrąglane w dół i ograniczone do zakresu od 0 do `resolution.pool.max`. Rzucane pochłanianie nadal odejmuje sukcesy po rzucie obrażeń; nie zmniejsza puli kości, więc minimum nie chroni przed nim sukcesów. Odporność i niewrażliwość nadal działają. Ciosy wydające inicjatywę ignorują minimum, tak jak ignorują obrażenia broni i pochłanianie; ciosy zabierające inicjatywę go używają.

Broń może zastąpić wspólne minimum przez `item.attack.damage.minimum`. Przyjmuje te same odwołania do wartości na posiadaczu albo `{ "stat": "overwhelming" }` dla jednej z własnych liczbowych statystyk przedmiotu. Zadeklarowane zero także zastępuje wspólne minimum. Różni się to od istniejącego `floor` broni, który gwarantuje określone obrażenia po pochłonięciu. Dodatkowe klauzule obrażeń i efekty dodatkowe nie otrzymują kolejnego minimum. Zapis walki i dziennik pokazują rozstrzygnięte minimum obok kości. Zarówno klucz walki, jak i klucz broni wymagają w pakiecie **Capability API 1.146**, także dla broni w zewnętrznych plikach katalogów.

<a id="a-hit-that-dazes"></a>
#### Trafienie, które oszałamia

```json
"daze": {
  "over": { "abilityScore": "stamina" },
  "measure": "damage",
  "condition": "dazed",
  "text": "The blow leaves them reeling until their next turn passes."
}
```

`combat.daze` jest przeznaczone dla walk pulami. Wartość `over` jest odczytywana z bieżącej karty **celu** bezpośrednio przed trafieniem. Jedno trafienie musi zadać **ściśle więcej** obrażeń niż ta liczba, po pochłanianiu, rzutach obronnych i odporności. Jego klauzule obrażeń liczą się razem; osobne trafienia nigdy nie sumują się na potrzeby oszołomienia. Na torze zaznaczanym za cios trafienie zadające obrażenia liczy się jako jeden poziom. Cios zabierający inicjatywę zamiast zdrowia nie może oszołomić. `measure` to obecnie tylko `"damage"`.

Cel pomija dokładnie swoją następną turę. Kolejne oszałamiające trafienia przed tą turą nie dodają kolejnych pominięć. Pominięta tura nadal odlicza czas trwania stanów i wykonuje pozostałe aktualizacje na końcu tury, łącznie ze zmianami rund i ponownym rzutem inicjatywy. Zapisanie i ponowne wczytanie walki zachowuje oczekujące pominięcie. `condition`, jeśli występuje, wskazuje zadeklarowany stan karty. Walka oznacza nim cel, dopóki pominięta tura nie minie albo walka się nie skończy. Stan już obecny pozostaje na miejscu; niewrażliwość na stan zapobiega oznaczeniu, ale nie pominięciu. `text` to opcjonalna narracja, a nie kolejny efekt. Dziennik i kontekst walki dla Mistrza Gry zapisują trafienie i pominięcie. Klucz wymaga **Capability API 1.147**.

<a id="the-target-chooses-the-wound-kind"></a>
#### Cel wybiera rodzaj rany

Dodaj `remap` do istniejącego mapowania `combat.damageKinds`; zachowaj jego `default`, `byType` i `marks`:

```json
"damageKinds": {
  "default": "bashing",
  "byType": { "bullet": "lethal", "fire": "aggravated" },
  "marks": "per-point",
  "remap": [
    { "when": { "field": "vampire" }, "from": "lethal", "to": "bashing", "tags": ["firearm"] }
  ]
}
```

Walka pulami najpierw wybiera rodzaj ataku według jego zwykłego mapowania, a potem odczytuje `when` każdego przemapowania na **celu**. Liczba różna od zera włącza regułę. `from` i `to` muszą być rodzajami na torze ran zdrowia. Wygrywa pierwsza pasująca reguła; przemapowania nie łączą się w łańcuchy. Można ich podać najwyżej 12. Z `tags` co najmniej jeden musi pasować do ataku: broń już ma `item.tags`, a mechanika katalogu i obrażenia stworzeń już mają `qualities`. Te nazwy pochodzą z `items.tags`. Bez `tags` może pasować każdy atak tego rodzaju. Nie potrzeba nowego pola tagów ataku.

Wynikowy rodzaj decyduje zarówno o **pochłanianiu**, jak i o znacznikach ran. Śmiertelne trafienie z broni palnej może więc wobec wampira stać się obuchowym i używać pochłaniania obuchowego; ta sama broń palna wobec kogoś innego albo ostrze wobec tego wampira zachowuje swój zwykły rodzaj. Pierwotny _typ_ obrażeń ataku nie zmienia się na potrzeby odporności i niewrażliwości. Każda klauzula obrażeń używa własnego rodzaju i tagów ataku. Zapis walki i dziennik pokazują pierwotne i przemapowane rodzaje, a prognoza obrażeń odczytuje tę samą regułę. Stworzenie bez karty może spełnić warunek ze stałą wartością, ale nie ma wartości z karty, które te reguły mogłyby odczytać. Daj mu kartę stworzenia, jeśli przemapowanie potrzebuje wartości z karty. Tylko nowy klucz `remap` wymaga **Capability API 1.148**; starsze mapowania rodzajów obrażeń zachowują dotychczasową zgodność.

<a id="initiative-that-attacks-move"></a>
#### Inicjatywa przesuwana atakami

Niektóre systemy pul utrzymują inicjatywę jako liczbę przez całą walkę i pozwalają atakom ją przesuwać: jeden sposób ataku odbiera ją celowi, inny wydaje inicjatywę atakującego jako obrażenia, a kto spadnie do ustalonej granicy, ulega załamaniu. Walka `dice-pool` może to wyrazić (Capability API 1.48):

```json
"initiative": {
  "pool": { "abilityMod": "nerve" },
  "plus": 3,
  "resource": {
    "base": 3,
    "styles": [
      { "id": "press", "label": "Press", "takes": { "gain": 1 } },
      { "id": "telling", "label": "Telling blow", "spends": { "onMiss": [[0, 1], [6, 2], [11, 3]] } }
    ],
    "crash": { "at": 0, "condition": "reeling", "bonus": 5, "recoverAfter": 3 }
  }
}
```

- **Otwarcie.** Na początku walki każdy rzuca `pool` kośćmi, a sukcesy plus `plus` dają jego wartość, więc `resource` wymaga `pool`: sumowany rzut inicjatywy wyznacza tylko kolejność tur. `initiativeModifier` stworzenia to jego pula, bo każda liczba dodawana w walce pulami to kości. Wartość jest zachowywana: nigdy nie rzuca się nią ponownie (`each` obok `resource` jest odrzucane), a na początku każdej rundy kolejność jest sortowana według bieżących wartości.
- **Style.** Każdy atak (wiersz ataku, zdolność lub wpis katalogu z rzutem na trafienie zadający obrażenia, akcja stworzenia, która to robi, oraz akcja złożona z innych akcji) jest oferowany raz dla każdego stylu, a gracz wybiera styl przed celem. Możesz zadeklarować najwyżej cztery style. Każdy albo zabiera, albo wydaje inicjatywę i co najmniej jeden musi ją zabierać. Wybór niewskazujący stylu jest wykonywany w pierwszym; wybór stylu, w którym atak nie jest oferowany, jest odrzucany. Atak zachowuje styl, w którym go wykonano, do swojego końca, nawet gdy reakcja zmieni wartość inicjatywy atakującego, zanim cios dosięgnie celu.
- **Styl zabierający.** Przy trafieniu obrażenia rzuca się jak zwykle (dodatkowe kości z trafienia, kości broni, pochłanianie według rodzaju, automatyczne sukcesy), a zliczony wynik jest odejmowany od wartości celu zamiast od jego zdrowia. Atakujący zyskuje całość plus `gain`.
- **Styl wydający.** Oferowany tylko wtedy, gdy wartość atakującego jest powyżej granicy załamania (0, gdy nie podasz `crash`), i nigdy dla akcji złożonej z innych akcji, bo wartość wydaje się na jeden cios. Przy trafieniu obrażenia to wartość atakującego z chwili ataku, rzucana jako kości przeciw progowi obrażeń, i nic poza tym: bez kości broni, bez dodatkowych kości z trafienia, bez automatycznych sukcesów, bez pochłaniania. Zaznacza zdrowie własnym rodzajem obrażeń ataku. Po zakończeniu ataku inicjatywa atakującego wraca do `base`, jeśli trafił jakikolwiek cel. Jeśli chybił wszystkie cele, traci tyle, ile określa `onMiss` dla inicjatywy z chwili ataku. `onMiss` to tabela progów: pary `[at least, lose]` w kolejności rosnącej. Poniżej pierwszego progu nie traci nic.
- **Załamanie.** Wartość, która spadnie do `crash.at` lub niżej, oznacza załamanie: na walczącego zostaje nałożony `condition` (jeden z twoich stanów, opcjonalny), a ten, kto go tam zepchnął, zyskuje `bonus`. Chybienie, które załamuje samego wykonawcę, nikomu nie daje premii. Załamany walczący nie może używać stylu wydającego. Załamanie ustępuje, razem ze stanem, gdy jego wartość znów wzrośnie powyżej `crash.at`, po `recoverAfter` jego własnych tur (jego wartość wraca do `base` na początku tej tury) oraz gdy walka się skończy, jakkolwiek się skończy. Ktoś, czyj rzut otwierający wynosi `crash.at` lub mniej, zaczyna walkę załamany. `base` musi być powyżej `crash.at`, inaczej powrót do `base` ponownie by go załamał.

Menu pokazuje osobną prognozę każdego stylu: szansę trafienia oraz inicjatywę, którą zabrałby styl zabierający, lub obrażenia, które zadałby styl wydający. Panel statusu pokazuje wartości wszystkich, a dziennik podaje każdą zmianę i jej przyczynę: "Ada zyskuje 5 inicjatywy za doprowadzenie Rats do załamania; ma teraz 14." Przy wyborze Engine patrzy o jedną turę naprzód: porównuje zabranie inicjatywy teraz i wydanie jej później z wydaniem jej teraz, a potem ponownie od `base`.

<a id="a-fight-thrown-in-symbol-dice-symbol-pool"></a>
### Walka rzucana kośćmi symbolicznymi: `symbol-pool`

Zestaw `symbol-pool` odczytuje symbole zamiast liczb i tak samo mogą działać jego walki, więc Engine prowadzi całą walkę bez pytania Mistrza Gry, jaki efekt dał symbol przewagi. `"kind": "symbol-pool"` wymaga, aby `resolution.kind` miało wartość `"symbol-pool"`, i odczytuje arkusz tak, jak już robią to twoje testy symboliczne:

- Liczba trafienia to kości atakującego. W arkuszu liczba wiersza ataku to jego atrybut i rangi umiejętności razem: większa wartość określa, iloma kośćmi się rzuca, a mniejsza – ile z nich się ulepsza, tak jak `pool.build: "larger-upgraded"` buduje test. Akcja stworzenia podaje to przez `toHit` (swoje kości) i `upgrades` (ile z nich zostaje ulepszonych), co wymaga puli z kością `upgrade`, która nie jest budowana przez `sum`.
- `defense` to liczba kości trudności rzucanych przeciw kościom atakującego. `defense` stworzenia to jego własna liczba tych kości. Osłona i modyfikator `defense` ze stanu dodają kości trudności.
- Modyfikator ataków, rzutów obronnych lub testów ze stanu oraz kara za rany wskazana w `penaltyFrom` dają kości wzmocnienia, gdy pomagają, i kości przeszkody, gdy utrudniają, więc są liczbami `flat`: modyfikator rzucany (`dice`) jest odrzucany. Rzut z utrudnieniem (daleki zasięg, utrudnienie ze stanu) otrzymuje jedną kość przeszkody więcej, a rzut z ułatwieniem – jedną kość wzmocnienia więcej.
- Sukcesy netto (w liczbie twojego `success.needed`) zapewniają trafienie. Liczba rzutu obronnego to jego kości, a trudność to kości przeciwko nim; test przeciwstawny rzuca kości każdej strony i wygrywa większa liczba sukcesów netto. Inicjatywę można rzucać jako pulę (`initiative.pool`): jej sukcesy netto dają wartość.
- Obrażenia są sumowane tak jak w walce `attack-vs-defense`. Każdy sukces netto dodaje do trafienia `damage.perSuccess` (jeden): każdy sukces (`"counts": "all"`) lub tylko te ponad wymagane do trafienia (`"beyond"`), a pochłanianie celu odejmuje się od całego ciosu, nigdy poniżej zera.
- Nic nie daje krytycznej porażki i nic nie podwaja rzutu obrażeń. Trafienie krytyczne kupuje się za symbole.

Działanie symboli określa blok `symbols`:

```json
"symbols": {
  "damage": { "perSuccess": 1, "counts": "all" },
  "soak": { "all": { "derived": "soak" } },
  "spends": [
    { "id": "boost", "label": "Boost an ally", "by": "attacker", "symbol": "a", "cost": 1, "boost": { "dice": 1, "on": "attacker-ally" } },
    { "id": "crit", "label": "Critical", "by": "attacker", "symbol": "a", "cost": 2, "when": "hit", "critical": true, "condition": { "id": "injured", "on": "target", "rounds": 3 } },
    { "id": "triumph", "label": "Triumphant blow", "by": "attacker", "symbol": "t", "cost": 1, "when": "hit", "critical": true, "damage": 2 },
    { "id": "strain", "label": "Overextend", "by": "target", "symbol": "h", "cost": 2, "track": { "id": "strain", "by": 1, "on": "attacker" } },
    { "id": "setback", "label": "Opening", "by": "target", "symbol": "h", "cost": 1, "setback": { "dice": 1, "on": "attacker" } },
    { "id": "despair", "label": "Weapon slips", "by": "target", "symbol": "d", "cost": 1, "condition": { "id": "disarmed", "on": "attacker" } }
  ]
}
```

- `soak`: to, co cel odejmuje od każdego trafienia, odczytywane z jego arkusza. `all` to odwołanie do wartości dla dowolnego rodzaju obrażeń, a `byKind` – po jednym dla każdego rodzaju twojego toru zdrowia, z pierwszeństwem przed `all` dla swojego rodzaju. Stworzenie podaje własne jako `soak: { "all": 2 }`, co wymaga zadeklarowania tego `soak`.
- `spends`: do 16 efektów, które kupuje symbol pozostały po anulowaniu w rzucie ataku. Liczba `cost` symboli `symbol` kupuje efekt raz, a `max` (jeden) określa, ile razy można go kupić w jednym rzucie; efekt dający `condition` lub `critical` działa raz, więc jego `max` pozostaje równe jeden, a żadne dwa efekty nie nakładają tego samego stanu (ani dwóch z jednej grupy `oneAtATime`) na tę samą osobę w tym samym rzucie. Efekt nie zostaje kupiony, jeśli niczego by nie zrobił: jego stan nie zostałby nałożony (jest blokowany lub posiadacz ma już stan tego rodzaju) albo na jego torze nie ma miejsca na cały krok w danym kierunku (miejsce mógł już wykorzystać wcześniejszy efekt z tego samego rzutu). `by` określa, która strona wybiera efekt: atakujący wydaje sprzyjające mu symbole (przewagę, triumf), a cel te sprzyjające celowi (zagrożenie, rozpacz). Dany symbol wydaje jedna strona, a efektu nigdy nie kupuje się za sukcesy, które już zapewniają trafienie i zwiększają jego obrażenia.
- `when`: efekt kupuje się tylko przy `hit`, tylko przy `miss` albo przy obu (`any`, domyślnie). `damage` (obrażenia dodawane do trafienia przed pochłanianiem) i `critical` (trafienie jest krytyczne, więc działa klauzula z `onCritical`, a dziennik to odnotowuje) wymagają `"when": "hit"` i `"by": "attacker"`.
- Działanie kupionego efektu, dowolne z następujących: `condition` nakłada na kogoś jeden z twoich stanów, na `rounds` lub dopóki coś go nie zakończy; `track` przesuwa zwykły bieżący tor o `by` (napięcie, stres), nigdy tor zdrowia; `boost` i `setback` dodają tyle kości do następnego rzutu wykonanego w tej walce przez osobę, której dotyczą, a ten rzut je zużywa. `on` to `attacker`, `target`, `attacker-ally` lub `target-ally`; sojusznik to następna osoba danej strony, która będzie miała turę, a efekt bez dostępnego takiego sojusznika nie jest kupowany.
- `worth`: opcjonalne, wartość kupowanego efektu w punktach obrażeń według AI. Bez tego Engine oblicza ją na podstawie działania: obrażenia są warte tyle, ile wynoszą, stan jest wart dwa, kość w następnym rzucie nieco ponad pół, a krok toru pół – przeciw drugiej stronie lub dla własnej strony wybierającego, gdy obniża tam tor albo dodaje kości wzmocnienia. Efekt nic niewarty dla wybierającego nigdy nie jest kupowany.

Engine kupuje dla każdej strony efekty warte najwięcej za posiadane przez nią symbole, zarówno dla graczy, jak i przeciwników, i wypisuje każdy w dzienniku. Gracz może zamiast tego wybierać samodzielnie: po zaznaczeniu na ekranie walki **Choose my own symbol spends** (samodzielny wybór wydawania symboli) rzut, który zostawia coś do kupienia granemu przez niego członkowi drużyny, czeka, aż gracz wybierze efekty po jednym, przyjmie wybór Engine dla reszty lub zrezygnuje z dalszego wydawania. Jego wybór podlega tym samym zasadom co wybór Engine (koszt, `max`, `when` i to, co mogłoby zadziałać), a Engine nadal wybiera za wszystkich pozostałych. Zestaw zasad nie potrzebuje do tego żadnych zmian. Niewydane przez nikogo symbole pozostają przy rzucie do opisania przez Mistrza Gry. Prognoza menu uwzględnia każdy możliwy wynik rzutu: szansę trafienia i obrażenia trafienia z jego sukcesami i kupionymi efektami, po pochłanianiu. AI ocenia według tego każdy atak, odejmując koszt efektów, które mogłaby kupić druga strona.

**Co pozostaje Mistrzowi Gry.** Koszt efektu kupowanego za symbole należy do zestawu zasad, a nie do poszczególnej broni, więc broń nie może mieć własnego progu trafienia krytycznego: zapisujesz trafienie krytyczne jako kupowany efekt wspólny dla wszystkich broni. Rzut w tabeli trafień krytycznych wykonuje Mistrz Gry. Przewaga w rzucie obronnym, teście lub teście przeciwstawnym niczego nie kupuje: wydaje się tylko symbole z rzutu ataku. Ulepszanie kości trudności w walce nie jest zaimplementowane.

<a id="saves-conditions-and-dying"></a>
## Rzuty obronne, stany i umieranie

Te sekcje opisują, przed czym chroni rzut obronny, stany przechowujące liczbę oraz umieranie.

<a id="saves-against-conditions-damage-or-magic"></a>
### Rzuty obronne przeciw stanom, obrażeniom lub magii

Modyfikator z `to: "saves"` może zawierać `against`. Wymaga co najmniej jednego z: `conditions` (identyfikatory stanów karty), `damage` (typy obrażeń) lub `magic: true`. Wystarczy jedno dopasowanie. Jeśli ustawisz też `saves`, rzut obronny musi pasować również do `saves`. Aby zawęzić w ten sposób ułatwienie, użyj `mode: "advantage"` modyfikatora, a nie `effects`. Te modyfikatory działają w stanach, osiągniętych poziomach torów lub wartości pochodnych oraz w efektach przedmiotów. Dla cech rasy wywiedź wartość z wyboru rasy na karcie i dołącz modyfikator do poziomu osiąganego, gdy ta wartość wynosi 1. Przykładowe modyfikatory:

```json
[
  {
    "$comment": "Dwarven Resilience",
    "to": "saves",
    "mode": "advantage",
    "against": { "conditions": ["poisoned"], "damage": ["poison"] }
  },
  { "$comment": "Fey Ancestry", "to": "saves", "mode": "advantage", "against": { "conditions": ["charmed"] } },
  {
    "$comment": "Gnome Cunning",
    "to": "saves",
    "saves": ["int_save", "wis_save", "cha_save"],
    "mode": "advantage",
    "against": { "magic": true }
  }
]
```

Brave używa `conditions: ["frightened"]`. Magic Resistance używa `magic: true` bez `saves`, na poziomie wywiedzionym z karty stworzenia lub na poziomie toru. `applies` akcji liczy się, nawet jeśli rzut obronny zapobiega stanowi; jej obrażenia obejmują każdą klauzulę `plus`. Nazwy obrażeń są dopasowywane bez względu na wielkość liter. Magia oznacza cechę `"magical"` z 1.101: `mechanics.qualities` katalogu (nawet bez obrażeń), `damage.qualities` akcji stworzenia albo tagi przedmiotu będącego bronią. Zaklęcie musi mieć tę cechę; sama jego nazwa lub katalog nie czyni go magicznym. Rzut obronny kończący stan, łącznie z `saveWhenDamaged` i `saveEnds.at: "damaged"`, jest rzutem tylko przeciw temu stanowi. Rzuty obronne koncentracji i przeciw śmierci nie są przeciw niczemu. Poza walką żądania rzutów obronnych od Mistrza Gry nie zawierają uporządkowanego źródła ani stanu; `against` nigdy do nich nie pasuje. Karta, szczegóły przedmiotu, szczegóły bitwy i podsumowanie karty dla Mistrza Gry pokazują te ograniczenia. Wymaga schemaVersion 2 i capabilityApi 1.134 lub nowszego.

<a id="conditions-with-a-value"></a>
### Stany z wartością

Niektóre stany przechowują liczbę: frightened 2 daje -2 do rzutów, a slowed 1 zabiera turze jedną akcję. Nadaj stanowi `value`, a walka zachowa tę liczbę, będzie ją odliczać i pokazywać. Poniższe klucze są opcjonalne. Klucze wymagają Capability API 1.860, a pakiet, który dostarcza którykolwiek z nich, to deklaruje.

Ten przykład dotyczy wymyślonego systemu. Dread przechowuje liczbę do 4 i spada o 1, gdy kończy się tura posiadacza. Mire zabiera po jednej akcji za każdy punkt. Oba są stanami wymienionymi na karcie, a `action` jest pierwszym budżetem w `combat.economy`.

```json
{
  "conditions": [
    {
      "condition": "dread",
      "value": { "max": 4, "decreases": { "at": "turn-end", "by": 1 } },
      "modifiers": [
        { "to": "attacks", "perValue": -1, "kind": "status" },
        { "to": "saves", "perValue": -1, "kind": "status" },
        { "to": "checks", "perValue": -1, "kind": "status" },
        { "to": "defense", "perValue": -1, "kind": "status" }
      ]
    },
    {
      "condition": "mire",
      "value": { "max": 3 },
      "budgets": [{ "budget": "action", "perValue": -1 }]
    }
  ]
}
```

#### Liczba

- **`value`** przechowuje liczbę całkowitą od 1 do `max`, a `max` wynosi od 1 do 100. `decreases` zmniejsza ją o `by` (od 1 do `max`), gdy tura posiadacza się zaczyna albo kończy, a przy 0 stan się kończy. Wszelkie `rounds` albo rzut obronny, z którymi stan został nałożony, działają jak zawsze. Stan z `value` nie przyjmuje `stacks` ani `oneAtATime`, bo sam jest już jedną liczbą.
- **`perValue`** to stała zmiana mnożona przez liczbę, więc `-1` przy dread 2 daje -2. Zapisuje się ją w modyfikatorze zamiast `flat`, od -100 do 100, oraz we wpisie `budgets` zamiast `flat`, od -10 do 10. Jest odrzucana w modyfikatorze, który ma też `flat`, `dice`, `times`, `mode` albo `atLeast`, oraz w stanie bez `value`. Poziom albo przedmiot nie mają własnej liczby, więc zapisują `flat`.
- **Budżet jest zmniejszany na początku tury.** Mire 1 zabiera swoją akcję, gdy zaczyna się następna tura posiadacza, nigdy w środku tury, więc akcja przekazana w jej trakcie przez stan albo sojusznika nie zostaje przez niego usunięta.
- **Nakładanie.** `applies` przyjmuje `"value": 2`, zwykłą liczbę całkowitą od 1 do 100, nie większą niż `max` stanu. Ten sam klucz przyjmuje też liczbę odczytaną z karty rzucającego i działają obie postacie. Bez podanej liczby stan jest nakładany z wartością 1.
- **Nakładanie ponownie.** Liczy się wyższa liczba, a liczby nigdy się nie sumują. Dread 1 nałożone na dread 3 zostawia dread 3. Przy tej samej liczbie zostaje ta, która trwa dłużej. Dwie równe liczby, które kończą się w różny sposób, na przykład jedna rzutem obronnym, a druga rundami, zostają obie, dopóki obie się nie skończą.
- **Dwa czasy trwania.** Niższa liczba, która trwa dłużej, pozostaje w tle. Mire 2 na 1 rundę nad mire 1 na 6 rund to mire 2, a gdy ta 1 runda minie, jest to mire 1 przez pozostałe 5. Liczba w tle odlicza rundy i zmniejsza się równocześnie z wyższą liczbą, a zaczyna działać, gdy tylko wyższa się skończy.
- **Co się kończy.** Gdy efekt kończy się sam (po upływie rund, udanym rzucie obronnym, powaleniu źródła lub zakończeniu koncentracji), usuwana jest tylko jego własna liczba, a liczba w tle zaczyna działać. Wyleczenie usuwa cały stan, łącznie z liczbami w tle.

<a id="numbers-of-one-kind"></a>
#### Liczby tego samego rodzaju

W jednym rzucie dwie kary tego samego rodzaju się nie sumują. Nadaj każdemu modyfikatorowi `kind`, czyli nazwę, którą wybiera twój zestaw zasad, a każdy rodzaj liczy swoją najlepszą premię i najgorszą karę. Premia i kara tego samego rodzaju liczą się obie. Rodzaje rozróżnia się wyłącznie po nazwie, więc `"status"` i `"item"` się sumują, tak samo jak modyfikator bez `kind`.

```json
{
  "conditions": [
    { "condition": "cowed", "modifiers": [{ "to": "attacks", "flat": -2, "kind": "status" }] },
    { "condition": "bolstered", "modifiers": [{ "to": "attacks", "flat": 1, "kind": "status" }] },
    { "condition": "cursed", "modifiers": [{ "to": "attacks", "flat": -1 }] }
  ]
}
```

Wojownik, który jest cowed, bolstered i cursed, przyjmuje -2 i +1 za status, co daje -1, oraz -1 z klątwy, która nie ma rodzaju: razem -2. Cowed i dread razem przyjmują gorszą z dwóch kar.

- Najpierw następuje zawężenie. Kara, która dotyczy tylko ataków dystansowych, jest porównywana z innymi karami tylko przy ataku dystansowym.
- Przy obrażeniach modyfikatory jednego rodzaju są porównywane w obrębie jednego typu obrażeń. Modyfikator, który nie wskazuje `damageType`, dodaje się do własnego typu ciosu, więc przy ciosie ogniem jest porównywany z modyfikatorem wskazującym ogień.
- `kind` zapisuje się w płaskim modyfikatorze albo modyfikatorze `perValue` stanu, poziomu lub przedmiotu, a także w modyfikatorach `contextual` wpisu. Jest odrzucany obok `dice`, `times`, `diceTimes`, `criticalDice`, `mode`, `add`, `atLeast` i `rescue`, i wymaga `flat` albo `perValue`.
- Kara `multipleAttack` nie ma rodzaju, więc zawsze się sumuje.
- Rzut wymienia tylko tę karę, która się liczyła: "14 + 9 - 2 (Dread 2) = 21".

#### Wyniki, które nakładają stan

Wpis `applies` może mieć `on`, czyli identyfikatory przedziałów wyniku (`resolution.outcomes.tiers`) rzutu obronnego akcji, przy których jest nakładany, także przy udanym rzucie obronnym. Bez `on` wpis jest nakładany, gdy rzut obronny się nie udaje. Wymaga `attackRoll.outcomes` ustawionego na `"resolution"` (zob. [Cztery stopnie sukcesu](#four-degrees-of-success)) i jest nakładany tylko przez akcję, która rzuca rzut obronny.

Wymyślona akcja stworzenia, Wail, która przy każdym wyniku nakłada inną liczbę dread. Krytyczna porażka dodatkowo wysyła cel w ucieczkę na rundę:

```json
{
  "id": "wail",
  "name": "Wail",
  "budget": "action",
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "none" },
  "applies": [
    { "condition": "dread", "value": 1, "on": ["success"], "duration": "instant" },
    { "condition": "dread", "value": 2, "on": ["failure"], "duration": "instant" },
    { "condition": "dread", "value": 3, "on": ["critical_failure"], "duration": "instant" },
    { "condition": "fleeing", "on": ["critical_failure"], "duration": { "rounds": 1 } }
  ]
}
```

Krytyczny sukces niczego nie nakłada. Ten sam stan może być wymieniony więcej niż raz, jeśli każdy wpis podaje swoje `on`, a dla tego samego stanu żaden przedział nie może wystąpić dwa razy.

#### Poza walką

- **Na karcie.** Liczba jest zapisywana razem ze stanem, a walka zaczyna się od liczby, którą trzyma karta. Stan, który odlicza się co turę, jak dread, kończy się wraz z walką, tak jak każdy stan z czasem trwania w rundach. Stan, który nie ma ani `decreases`, ani czasu trwania w rundach, zachowuje swoją liczbę po niej.
- **Mistrz Gry** ustawia liczbę poleceniem `[sheet: who="Name" op="condition" condition="Dread" state="on" value="2"]`. W przeciwieństwie do zaklęcia ustawia liczbę dokładnie, więc może ją też obniżyć. Przy stanie bez `value` `value` polecenia jest ignorowane i polecenie działa jak dotąd.
- **Ekran karty** daje stanowi z wartością liczbę do zwiększania i zmniejszania.
- **Testy poza walką** odczytują te same kary i tę samą regułę rodzajów.

#### Ograniczenia

- `kind` dotyczy tylko modyfikatorów. Premia już wliczona w liczbę samej karty, jak pancerz w obronie, nie ma rodzaju.
- Gdy walka trwa, niższa liczba czekająca pod spodem nie wykonuje rzutów obronnych, dopóki nie przejmie stanu. Gdy walka się kończy, rzuty obronne, które liczą sukcesy lub porażki, są rzucane także dla czekających liczb.
- Rozproszenie zdejmuje każdą liczbę, którą nałożyły jego zaklęcia, także czekającą, i zostawia liczby nałożone przez cokolwiek innego.
- Poza walką karta zachowuje jedną liczbę i jeden czas trwania dla każdego stanu. Wyższa liczba nałożona na kilka dni zastępuje niższą, a stan kończy się, gdy te dni miną, nawet jeśli niższa nie miała czasu trwania. Z dwóch czasów trwania przy tej samej liczbie karta zachowuje ten, który trwa więcej pełnych dni, gdy każdy dzień spędza się na odpoczynku, a przy remisie ten, który trwa dłużej, gdy żaden dzień nie jest spędzany na odpoczynku.
- Dwóch zaklęć jednego rzucającego na tym samym poziomie rozproszenie jednego z nich nie rozróżnia, więc obie liczby mogą zniknąć.
- `raisesMax` jest odrzucane w stanie z wartością. Podnieś maksimum zdrowia osobnym stanem.
- Przy `appliesOneOf` jeden stan jest wymieniony raz, ze wszystkimi wynikami w `on`. Ten sam stan nie może wskazać jednego wyniku dwa razy, niezależnie od ich `paidSteps`. Przy `sustains` jeden stan nie może trwać inaczej przy różnych wynikach.
- Polecenie Mistrza Gry w trakcie walki jest zastępowane przez własne wartości walki przy jej następnym kroku, jak każda wartość karty.

<a id="dying-as-one-counter"></a>
### Umieranie jako jeden licznik

Niektóre systemy prowadzą umieranie jako jedną liczbę, która rośnie i maleje, a nie jako dwa liczniki rzutów. `combat.dying` z `kind: "value"` (Capability API 1.875) stosuje tę regułę w walce, a karta zachowuje wynik. Blok wskazuje trzy bieżące tory twojej karty i liczby, których używa reguła:

```json
"dying": {
  "kind": "value",
  "track": "dying",
  "wounded": "wounded",
  "doomed": "doomed",
  "diesAt": { "derived": "dies_at" },
  "down": { "normal": 1, "critical": 2 },
  "recovery": { "dice": { "count": 1, "sides": 20 }, "dc": 10 },
  "damageWhileDown": { "normal": 1, "critical": 2 },
  "condition": "unconscious",
  "movesInitiative": true,
  "rescue": { "pool": "hero_points" }
}
```

| Klucz | Co robi |
| --- | --- |
| `track` | Licznik, który niesie powalona postać. Wymagane. |
| `wounded` | Opcjonalne. Drugi licznik: za każdym razem, gdy umieranie się kończy, rośnie o 1, chyba że kończy je `rescue` albo leczenie z `sparesWounded`. Postać, która upadnie ponownie, zaczyna umierać o tyle wyżej. |
| `doomed` | Opcjonalne. Trzeci licznik, który obniża liczbę zabijającą. Czyści się, gdy postać umiera. |
| `diesAt` | Gdzie licznik zabija: liczba całkowita od 1 do 20 albo wartość wyliczana przez twoją kartę, żeby atut mógł ją podnieść. |
| `down` | Wartość licznika po ciosie powalającym postać i wartość po trafieniu krytycznym. Każda od 1 do 10. |
| `recovery` | Zwykły test wykonywany na początku każdej tury postaci: jedna kość (`count` zawsze 1) o `sides` od 2 do 1000, przeciw `dc` plus bieżący licznik. `dc` to liczba całkowita od 1 do 100 albo, od Capability API 1.876, wartość wyliczana przez twoją kartę, żeby atut mógł ją obniżyć. |
| `damageWhileDown` | O ile cios podnosi licznik, gdy postać jest powalona, i o ile robi to trafienie krytyczne. |
| `condition` | Opcjonalne. Stan, w którym jest powalona postać. |
| `movesInitiative` | Opcjonalne, tylko `true`. Postać, która upada, wykonuje swoją turę tuż przed turą, w której upadła. |
| `rescue` | Opcjonalne (Capability API 1.876). `pool` wskazuje pulę bieżącą, na przykład punkty bohatera, która jest wydawana w całości, by utrzymać postać przy życiu, gdy licznik by ją zabił. Nie może to być pula, w której trzymane jest zdrowie. |

`track`, `wounded` i `doomed` muszą być trzema różnymi zwykłymi torami bieżącymi. Tor ran jest odrzucany, tak samo tor, który może być ukryty, i tor, na którym trzymane jest zdrowie. Każdy liczy od 0, więc `min` lub `default` inne niż 0 jest odrzucane, tak samo jak `startFrom`. Stałe `diesAt`, zapisane jako liczba lub jako `const`, musi być liczbą całkowitą od 1 do 20 i nie może przekraczać maksimum `track`. `diesAt` wyliczane przez twoją kartę jest przycinane do tego maksimum, więc daj torowi umierania maksimum co najmniej tak wysokie jak najwyższy próg, jaki może dać `diesAt`. W przeciwnym razie licznik nie odczyta progu, a postać na progu wyglądałaby tak samo jak ta, której do niego brakuje jednego kroku.

`recovery.dc` wyliczane przez twoją kartę jest odczytywane z karty umierającej postaci przy każdym teście. Ułamek jest zaokrąglany w dół do liczby całkowitej, a wynik jest trzymany między 1 a 100. Jeśli karta nie daje żadnej liczby, `dc` wynosi 1.

#### Co dzieje się z umierającym

Walka obsługuje umieranie członka drużyny z kartą w następujący sposób:

| Moment | Wynik |
| --- | --- |
| Spadek do 0 | Licznik przechodzi na `down.normal` albo na `down.critical` po trafieniu krytycznym lub po własnej krytycznej porażce postaci w rzucie obronnym przeciw obrażeniom, które przeszły, plus zranienie. Nakładany jest `condition`, chyba że upadek zabija postać. |
| Spadek z `movesInitiative` | Jej tura przesuwa się tuż przed turę, w której upadła, więc pierwszy test jest za rundę. Nikt nie traci ani nie powtarza tury. Gdy inicjatywa jest `resource` albo jest rzucana w każdej rundzie (`each`), następna runda idzie według tych liczb, więc test może nadejść wcześniej. |
| Początek jej tury | Postać wykonuje test odzyskiwania sił. Osiągnięcie trudności to sukces, a niedobór to porażka. Dziesięć lub więcej ponad nią albo pod nią to wynik krytyczny. Najwyższa ściana kości przesuwa wynik o stopień w górę, a najniższa o stopień w dół. Licznik zmienia się o -2, -1, +1 lub +2. |
| Obrażenia w czasie powalenia | Licznik rośnie o `damageWhileDown.normal` albo `.critical` po trafieniu krytycznym lub takiej krytycznej porażce. Zranienie nie jest dodawane ponownie. |
| Licznik dochodzi do 0 po teście albo ktoś stabilizuje postać | Zranienie rośnie o 1. Postać nadal ma 0 zdrowia i zachowuje `condition`, a nie wykonuje już testów. |
| Obrażenia, gdy postać jest ustabilizowana na 0 | Umieranie zaczyna się od nowa, jakby postać właśnie upadła, razem ze zranieniem. |
| Uleczenie powyżej 0 | `condition` schodzi, a postać działa w następnej turze. U postaci, która nadal umiera, licznik umierania jest ustawiany na 0, a zranienie rośnie o 1, chyba że leczenie ma `sparesWounded`. Ktoś, kto był już ustabilizowany, dostał zranienie, gdy licznik doszedł do 0, a leczenie zostawia je bez zmian. |
| Licznik dochodzi do `diesAt` pomniejszonego o zagładę | Postać nie żyje. Najpierw czyści się zagłada, potem umieranie jest zapisywane jako `diesAt`, więc karta nadal odczytuje śmierć. |
| Licznik doszedłby do tego progu, przy `rescue` | Jeśli pula ma co najmniej 1, wydawana jest cała i postać żyje: licznik przechodzi na 0, zranienie zostaje bez zmian, a postać leży ustabilizowana na 0 zdrowia z nałożonym `condition`. Przy pustej puli postać umiera. |
| Zagłada obniża próg do 0 | Natychmiastowa śmierć. |

Kilka szczegółów:

- **Stan zostaje nałożony.** Dopóki ktoś jest na 0 pod tą regułą, nic nie zdejmuje z niego `condition`: ani obrażenia, ani wygasły zegar, ani koniec walki. Schodzi, gdy zostanie uleczony powyżej 0. Inny stan, który kończy się od obrażeń, nadal się kończy.
- **Umieranie zaczyna się pierwsze.** Wszelkie obrażenia spowodowane następnie przez powalenie liczą się jako obrażenia w czasie powalenia, na przykład obrażenia od upadku latającego albo od efektu, któremu zapobiegała jego koncentracja.
- **Co obejmuje ratunek.** Ratunek uruchamia się zawsze, gdy licznik miałby osiągnąć próg: upadek, cios w czasie powalenia, nieudany test odzyskiwania sił albo krytyczną porażkę przy udzielaniu pierwszej pomocy. Działa samoczynnie, a dziennik mówi, co wydano. Gdy zagłada obniża próg do bieżącej wartości licznika postaci, nic się nie wydaje i postać ginie. Tak samo działa efekt zabijający od razu, a na cios, który i tak na pewno zabije, nic się nie wydaje. Po ratunku kolejny cios znów zaczyna umieranie, tak jak u każdego ustabilizowanego.
- **Test jest zwykły.** Efekty zmieniające rzuty obronne go nie dotyczą.
- **Rozpoczęcie walki z 0 zdrowia.** Dla postaci, która zaczyna walkę z 0 zdrowia, Engine odczytuje kartę: licznik umierania powyżej 0 jest zachowywany, a licznik 0 oznacza ustabilizowanie tylko tam, gdzie karta niesie znak stabilności. W przeciwnym razie postać zaczyna umierać od `down.normal` plus zranienie, jakby właśnie upadła. Licznik umierania pozostawiony postaci ze zdrowiem powyżej 0 jest czyszczony na początku walki, bez dodawania zranienia. Członek drużyny, który jest stworzeniem z bestiariusza z kartą, podlega tej samej regule.
- **Przeciwnicy i sojusznicy bez karty.** Przeciwnik na 0 wypada z walki, jak w każdej walce, i tak samo sojusznik walczący z bloku statystyk bez karty.
- **Nikt nie stoi.** Walka jest przegrana, gdy tylko nikt w drużynie nie stoi, nawet jeśli któryś członek nadal umiera. Trwa dalej tylko wtedy, gdy umierający członek ma `regenerates` działające na 0, które może go postawić na nogi na początku tury.
- **Natychmiastowa śmierć.** Pod tą regułą sama siła ciosu nigdy nie zabija. Cios zabija tylko wtedy, gdy doprowadzi licznik do jego progu. `instantDeath` należy do `kind: "saves"` i tutaj nie jest odczytywane.
- **Held Ground.** Dopóki działa Held Ground, postacie powalone przez ten efekt pozostają ustabilizowane. Gdy efekt kończy się podczas walki i jego zakończenie je powali, zaczynają umierać od razu i nic się nie rzuca za to, co są winni (uwolnienie, które ich nie powala, zabija ich). Poza walką dług Held Ground spłaca się rzutami przeciw śmierci, których ta reguła nie rzuca, więc Mistrz Gry dostaje o tym informację i rozstrzyga go, jak dla zestawu zasad bez reguły umierania.

Poza walką ta sama reguła działa dla poleceń karty od Mistrza Gry, przycisku **odpoczynku**, użytych przedmiotów i przedmiotów, które ranią przy dotyku. Zranienie kogoś na 0 podnosi umieranie, tak samo jak każda szkoda zadana przez stan w miarę upływu dni: trzy dni, z których każdy rani, podnoszą je trzy razy, czy mijają razem, czy pojedynczo, a szkoda, która sprowadza postać na 0, zaczyna umieranie. Uleczenie je kończy i podnosi zranienie, jeśli postać jeszcze umierała, a martwej postaci zwykłe polecenie nie leczy ani nie przywraca odpoczynkiem. W jednej odpowiedzi Mistrza Gry upadek liczy się raz, jakkolwiek jest zapisany: umieranie rośnie o większą z liczb, tej, którą Mistrz Gry wpisał ręcznie, i tej z reguły, nigdy o ich sumę. Własne zmiany gracza na karcie nie uruchamiają reguły, choć karta na progu nadal odczytuje się jako martwa. Zdrowie trzymane na torze, a nie w puli, nie jest rozstrzygane poza walką, tak jak przy rodzaju saves.

`rescue` i `sparesWounded` działają tam także. Obrażenia stosuje się w kolejności zapisu, więc gdy ratunek zużyje pulę, kolejne obrażenia zastają ją pustą. Gdy postać umiera, podsumowanie karty dla Mistrza Gry podaje licznik wraz z progiem i liczbę, którą musi osiągnąć jej następny test odzyskiwania sił: "Dying 2 of 4 (recovery DC 12)". Postać, której z innego powodu nie da się już uratować, na przykład przez poziom z `defeats`, nie dostaje takiej liczby.

Co zostaje przy Mistrzu Gry:

- Wydanie puli, żeby przestać umierać, zanim licznik by zabił. `rescue` działa tylko na progu.
- Natychmiastowa śmierć od jednego ogromnego ciosu. Reguła nie odczytuje `instantDeath`.
- Koniec zranienia po leczeniu albo odpoczynku. To dzieje się poza walką.
- Ataki nieśmiercionośne i regeneracja, która trzyma umieranie poniżej śmierci.
- Testy odzyskiwania sił przeciwników.
- Testy odzyskiwania sił w fabule, które Mistrz Gry może rozegrać, zapisując umieranie w górę lub w dół ręcznie.

Zestaw zasad, który używa tego klucza, deklaruje Capability API 1.875, a starszy Engine go odrzuca. `recovery.dc` odczytywane z karty, `rescue`, `sparesWounded` oraz `recoveryDc` i `raisesDying` w teście przeciwstawnym wymagają 1.876.

<a id="first-aid-and-healing-that-spares-wounded"></a>
#### Pierwsza pomoc i leczenie, które nie podnosi zranienia

Pierwsza pomoc to test przeciwstawny przeciw własnej liczbie odzyskiwania sił umierającej postaci (Capability API 1.876). `recoveryDc` jest dodawane do tego, co postać musiałaby osiągnąć w teście odzyskiwania sił w tej chwili:

```json
{
  "id": "first_aid",
  "label": "Administer First Aid",
  "budget": "actions",
  "actions": 2,
  "attacker": { "checks": ["medicine"] },
  "targets": "ally",
  "targetDying": true,
  "recoveryDc": 5,
  "onWin": { "stabilizes": true },
  "onCriticalLoss": { "raisesDying": 1 }
}
```

Dla kogoś przy umieraniu 2 z `dc` równym 10 jest to test przeciw 17. Sukces zostawia postać ustabilizowaną, a zranienie rośnie o 1 jak zwykle. Krytyczna porażka podnosi jej umieranie o 1, co może ją zabić albo uruchomić `rescue`.

- **`recoveryDc`** to liczba od 0 do 100. Wymaga `"targetDying": true` i reguły umierania z `kind: "value"`, a zajmuje miejsce `defender`, `difficulty` i `defenderDc`. Walka oferuje ten test tylko przeciw komuś, kto umiera i nie jest jeszcze ustabilizowany.
- **`onCriticalLoss.raisesDying`** to liczba całkowita od 1 do 10. Wymaga tych samych dwóch rzeczy oraz walki z czterema wynikami (`attackRoll.outcomes` ustawione na `"resolution"`), jak wszystko w `onCriticalLoss`. Może stać samo albo obok `appliesToActor`.
- **Potrzebne narzędzie.** Noszony przedmiot może trzymać stan na tym, kto go nosi (`worn.keepsOn`), a `actorHolds` testu może tego stanu wymagać, więc pierwsza pomoc jest oferowana tylko komuś, kto ma narzędzia pod ręką.

Leczenie, które kończy umieranie bez podnoszenia zranienia, mówi `"sparesWounded": true`, we wpisie katalogu albo w użyciu przedmiotu. Ten klucz jest odrzucany przy czymkolwiek innym niż `heal` oraz w zestawie zasad, którego reguła umierania nie ma `wounded`.

<a id="turns-actions-and-contests"></a>
## Tury, akcje i testy przeciwstawne

Te sekcje opisują, co można wydać w turze, oraz ruchy będące testami przeciwstawnymi zamiast ataków.

<a id="later-attacks-and-actions-that-cost-more"></a>
### Późniejsze ataki i akcje kosztujące więcej

Niektóre systemy dają turze trzy akcje, ustalają koszt niektórych akcji na dwie z nich i odejmują karę od każdego ataku po pierwszym. Te zasady ustawiają dwie grupy kluczy i obie wymagają Capability API 1.856. Te reguły kosztów dotyczą każdego zestawu zasad, niezależnie od tego, czy zapisuje którykolwiek z tych kluczy:

- Teleportacja połączona z darmowym uderzeniem kosztuje tyle, ile kosztuje teleportacja, gdy uderzenie wykonuje się pierwsze.
- Darmowe zaklęcie rzucone przez takie, które powiela inne, kosztuje tyle, ile kosztuje to drugie.
- Wariant zaklęcia bez własnego wiersza na liście, rzucony przez stworzenie, dopuszczony przez stan albo przechowywany w przedmiocie lub stworzeniu, zużywa budżet listy swojego zaklęcia.
- Oczekiwane obrażenia `sequence` pomijają dalszą akcję, której pierwszy atak nie sięga tego celu, oraz atak wykonywany tylko w powietrzu (`whileFlying`) przez stworzenie na ziemi. Tę liczbę odczytuje przeciwnik wybierający akcję.
- Stworzeniu na ziemi nie jest oferowana `sequence` złożona wyłącznie z ataków `whileFlying`.

#### Kara za późniejsze ataki

Zapisz `multipleAttack` w `attackRoll`. Pierwszy atak w turze nie przyjmuje kary, drugi przyjmuje pierwszy krok, trzeci drugi krok, a ostatni krok powtarza się dla każdego następnego ataku.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  }
}
```

- **Co liczy się jako atak.** Wszystko, co rzuca na trafienie: broń, atak zaklęciem, akcja stworzenia, każdy atak wewnątrz `sequence` i test oznaczony `strike`. Kara testu dotyczy tylko rzutu atakującego, nigdy rzutu obrońcy.
- **Jeden atak, bez względu na liczbę celów.** Jedno użycie wycelowane w kilka celów albo na obszar to jeden atak. Każdy rzut w nim przyjmuje tę samą karę.
- **Tylko we własnej turze atakującego.** Atak wykonany jako reakcja we własnej turze liczy się jak każdy inny. Atak wykonany poza własną turą nie przyjmuje kary i nie jest liczony, chyba że został przygotowany (zob. następny punkt). Akcje leża i akcje legendarne również nie przyjmują kary i nie są liczone.
- **Atak przygotowany** zajmuje miejsce, które miał, gdy jego użytkownik go przygotowywał, i karę tego miejsca, nawet gdy wychodzi w turze kogoś innego. Przygotowany po jednym ataku jest drugim atakiem. Atak wykonany po przygotowaniu tego nie zmienia.
- **Atak wstrzymany do późniejszej tury** liczy się raz, gdy trafia, a nie w turze, w której został zaczęty.
- **Lżejsze ataki.** O tym, które kroki przyjmuje, decyduje wykonywany atak. Oznacz broń kolumną typu tak lub nie i nazwij tę kolumnę w `lighter.column` albo zapisz `lighter: true` w `mechanics` wpisu katalogu, w akcji stworzenia lub w `attack` przedmiotu. Zapisanie `lighter` gdziekolwiek bez `lighter.steps` jest odrzucane.
- **Tylko sumowane kości.** Walka `dice-pool` lub `symbol-pool` odrzuca `multipleAttack`.
- **Co widzi gracz.** Szanse w menu, szanse w oknie i szanse, które rozważa przeciwnik, uwzględniają karę. Dziennik nazywa ją miejscem w turze: "12 + 9 - 5 (second attack) = 16", potem "third attack", potem "attack 4" i tak dalej.

#### Akcja kosztująca więcej niż jeden

Nadaj akcji cenę przez `actions`, liczbę całkowitą od 1 do 10. Skąd pochodzi cena — wygrywa pierwsze dopasowanie:

1. Własne `actions` wpisu: `mechanics` wpisu katalogu, `use` przedmiotu, akcja stworzenia albo test przeciwstawny.
2. Kolumna `actions` listy zdolności: `{ "list": "knacks", "budget": "beats", "actions": { "column": "beats" } }` w `combat.abilities` odczytuje cenę każdego wiersza z jego kolumny `beats`. Kolumna liczy się tylko jako liczba całkowita od 1 do 10. Puste pole, 0 lub cokolwiek innego odczytuje się jako 1.
3. Jeden.

Jak płaci się cenę:

- **Wszystko z jednego budżetu.** Akcja jest oferowana tylko wtedy, gdy jeden budżet mieści całą cenę. Dodatkowe akcje, które stan dodaje do własnego budżetu akcji, liczą się, bo są w tym budżecie. Budżet, który przyznaje stan, jest osobny: nigdy nie jest dodawany do własnego budżetu wykonawcy, więc płaci za akcję tylko wtedy, gdy sam mieści całą cenę.
- **Kilka uderzeń z jednego zużycia.** Gdy lista ataków kupuje kilka uderzeń jednym zużyciem (`strikes`), cena dotyczy zużycia, a uderzenia pozostawione w zapasie zostają darmowe.
- **Akcje standardowe.** `standardCosts` wycenia je po nazwie: `"standardCosts": { "ready": 2 }`. Akcja, którą wpis przyznaje na innym budżecie, nadal kosztuje jeden z tego budżetu, niezależnie od tego, co mówi kolumna `actions` wiersza tego wpisu.
- **Ready.** Przygotować można tylko akcję kosztującą jeden, a przygotowanie kosztuje `standardCosts.ready`. Reakcja, która uruchamia przygotowaną akcję, kosztuje jeden.
- **Rzucenia wstrzymane i rozciągnięte.** Rzucenie wstrzymane do następnej tury albo takie, które zajmuje kilka tur, płaci swoją cenę za każdym razem, gdy płaci.
- **Akcje, które zawsze kosztują jeden.** Utrzymywanie (`sustains`), przesuwanie strefy, strząsanie czegoś i podnoszenie czegoś kosztują jeden.
- **Co widzi gracz.** Opcja kosztująca więcej niż jeden mówi o tym, "Spends 2 × Beat", a jej znacznik budżetu pokazuje liczbę. Menu Mistrza Gry mówi to samo. Przeciwnik porównuje wartość opcji kosztującej dwie akcje na akcję, więc nie rezygnuje z dwóch dobrych ataków dla zaklęcia wartego tylko nieco więcej niż jeden atak. Odmowa informuje, że w budżecie nie wystarczyło zasobów na opłacenie kosztu, a nie tylko że był pusty.

#### Tura z trzema akcjami

Ten przykład zamienia budżet `act` z Ember Roads w trzy Beat na turę (jego identyfikator pozostaje `act`, bo testy przeciwstawne i Second Breath wydają go i dają właśnie pod tym identyfikatorem). Ma zaklęcie kosztujące dwa z nich, lekki nóż i Ready kosztujące dwa. Pokazuje tylko klucze, których dotyczą te dwie reguły; reszta bloku jest jak w bloku Ember Roads powyżej. Jest zapisany dla karty, której lista `gear` ma kolumny nazwane w `attacks` i kolumnę `nimble` typu tak lub nie, a lista `knacks` ma kolumnę liczbową `beats`.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  },
  "economy": {
    "budgets": [
      { "id": "act", "label": "Beat", "per": "turn", "count": 3 },
      { "id": "answer", "label": "Answer", "per": "round", "count": 1 }
    ]
  },
  "standard": ["dodge", "ready"],
  "standardCosts": { "ready": 2 },
  "readying": { "budget": "answer" },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act", "actions": { "column": "beats" } }]
}
```

Wpis na liście `knacks`, który rzuca na trafienie i zapisuje własną cenę, mającą pierwszeństwo przed kolumną `beats`:

```json
{
  "id": "ember-lance",
  "label": "Ember Lance",
  "rows": [{ "list": "knacks", "values": { "name": "Ember Lance" } }],
  "mechanics": {
    "kind": "attack",
    "attackRoll": true,
    "amount": { "dice": "3d6" },
    "damageType": "fire",
    "actions": 2
  }
}
```

Dwie tury według tych reguł:

| Pozostałe Beat | Atak | Kara do rzutu |
| --- | --- | --- |
| 3 | Ember Lance, 2 Beat, pierwszy atak | brak |
| 1 | Uderzenie mieczem, drugi atak | -5 |

| Pozostałe Beat | Atak | Kara do rzutu |
| --- | --- | --- |
| 3 | Uderzenie nożem, pierwszy atak | brak |
| 2 | Uderzenie nożem, drugi atak | -4 |
| 1 | Uderzenie mieczem, trzeci atak | -10 |

Miecz nie jest oznaczony `nimble`, więc przyjmuje zwykły krok dla trzeciego ataku, niezależnie od tego, jaki krok przyjął wcześniej nóż. Gdy stan zabierze jedno Beat, tura mieści dwa: Ember Lance jest nadal oferowany, a nic po nim. Ready kosztuje dwa Beat, więc jest oferowany przy dwóch albo trzech pozostałych, i może wstrzymać atak kosztujący jedno Beat, ale nie Ember Lance. Uderzenie mieczem przygotowane po jednym ataku w turze postaci wychodzi przy -5, w turze kogoś innego. Przygotowane pierwsze, z uderzeniem wykonanym po nim, wychodzi bez kary. Akcja leża albo legendarne rzucenie wykonuje się na pożyczonej turze: dostaje w pożyczkę tyle Beat, ile potrzeba na opłacenie ceny, niezależnie od tego, ile zostało z własnej tury stworzenia, i nie przyjmuje kary, nawet po trzech własnych atakach.

<a id="contests-grabbing-shoving-breaking-free"></a>
### Testy przeciwstawne: chwytanie, pchanie, uwalnianie się

Niektóre ruchy nie są atakiem przeciw obronie, lecz testem przeciwstawnym: obie strony rzucają i wygrywa wyższy wynik. Chwycenie kogoś, przewrócenie go lub odepchnięcie oraz uwolnienie się działają w ten sposób, więc zestaw zasad definiuje każde z nich jako dane:

```json
"checks": [
  { "id": "brawn", "label": "Brawn", "value": { "abilityMod": "brawn" } },
  { "id": "wits", "label": "Wits", "value": { "abilityMod": "wits" } }
],
"contests": [
  {
    "id": "grab",
    "label": "Grab",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn", "wits"] },
    "onWin": { "applies": [{ "condition": "held" }] }
  },
  {
    "id": "break_free",
    "label": "Break free",
    "budget": "act",
    "attacker": { "checks": ["brawn", "wits"] },
    "defender": { "checks": ["brawn"] },
    "from": { "holding": "held" },
    "onWin": { "ends": [{ "condition": "held", "on": "actor" }] }
  },
  {
    "id": "shove",
    "label": "Shove back",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn"] },
    "ties": "attacker",
    "onWin": { "push": 4 }
  }
]
```

- **`checks`** to liczby odczytywane przez test przeciwstawny, każda będąca wartością z karty, odczytywaną raz na początku walki, tak jak obrona lub rzut obronny. Stworzenie zapisane zwykłymi liczbami podaje własne (`"checks": { "brawn": 2 }`); stworzenie z kartą odczytuje je z niej. Najwyżej 16 (więcej niż dwanaście wymaga Capability API 1.686).
- **Rzut.** Obie strony rzucają twoimi `attackRoll.dice` i dodają najlepszy z testów, których mogą tu użyć (`attacker.checks`, `defender.checks`). Wygrywa wyższa suma; remis wygrywa broniący się, chyba że `ties` ma wartość `"attacker"`. Dziennik podaje obie strony: "Juno tries Grab on Ash-hound: 12 (6 + 6) + 3 = 15 with Brawn against 2 (1 + 1) + 2 = 4 with Brawn, and wins."
- **Wygrana** robi to, co określa `onWin`, co najmniej jedną rzecz:
  - `applies` nakłada stany na przegranego, ze zwycięzcą jako ich źródłem, więc stan oznaczony `endsWhenSourceDown` kończy się, gdy trzymający padnie. `rounds` określa liczbę rund trwania stanu. Bez niego stan trwa, dopóki coś go nie zakończy. `endsAway: { "beyond": 5 }` (Capability API 1.879) kończy go, gdy odległość przegranego od zwycięzcy przekroczy podaną wartość w twojej jednostce odległości, na przykład gdy pchnięcie odsunie pochwycone stworzenie poza zasięg.
  - `ends` zdejmuje stany z wykonawcy lub celu.
  - `stabilizes`, `both` i `damage`: zob. [Testy przeciwstawne](ruleset-mechanics.md#contests) i `damage` poniżej.
  - `push` przesuwa przegranego prosto od zwycięzcy, o tyle we własnej jednostce odległości, zatrzymując się przed czymkolwiek stałym, kimkolwiek stojącym, krawędzią planszy i narożnikiem zbyt ciasnym, by się przecisnąć. To ruch wymuszony: nie zużywa ruchu przegranego i nie prowokuje ataków. Walka bez planszy nikogo nie przesuwa. Przegrana nic nie robi; tak wygląda nieudany chwyt. W walce z czterema wynikami krytyczna porażka może coś zrobić: zob. Rzut przeciw własnej trudności celu, niżej.
- **`from: { "holding": "held" }`** sprawia, że test przeciwstawny celuje tylko w tego, kto nałożył ten stan na wykonawcę, i pojawia się w menu tylko wtedy, gdy stan trwa: tak wyraża się uwolnienie.
- **`freeSlot: { "slot": "hands" }`** (Capability API 1.879) udostępnia test przeciwstawny tylko wtedy, gdy wykonawca ma wolne miejsce na przedmiot we wskazanej kategorii, tak jak chwyt w 5e wymaga wolnej ręki. Miejsce musi być jednym z twoich `items.slots`. Stworzenie bez arkusza zawsze traktuje się tak, jakby miało jedno wolne miejsce.
- **`reach`**, we własnej jednostce odległości, to zasięg; po pominięciu – sąsiednie pole. `reach` i `push` wymagają `combat.distance`.
- **`strike: true`** pozwala testowi zastąpić jedno uderzenie, gdy akcja kupuje kilka, tak jak atak: wykonany jako pierwszy zużywa budżet i zostawia resztę uderzeń w zapasie; wykonany przy uderzeniach w zapasie kosztuje jedno z nich. Tak chwyta i pcha przykład referencyjny 5e. Test `strike` liczy się też jako atak dla `combat.attackRoll.multipleAttack`, a jego rzut atakującego przyjmuje karę. Rzut obrońcy nigdy jej nie przyjmuje.
- **`actions`** (Capability API 1.856) określa, ile ze swojego budżetu zużywa jedno użycie testu: liczba całkowita od 1 do 10, jeden po pominięciu.
- **W menu** test przeciwstawny ma własną grupę i podaje szansę wygranej. Przeciwnik prowadzony przez Engine rozważa testy tak jak inne opcje, ale przypisuje im niską wartość: chwyt lub pchnięcie przygotowują późniejsze akcje, a uwolnienie jest warte najwięcej, ale tylko wtedy, gdy przeciwnik jest trzymany. Mistrz Gry prowadzący przeciwnika wybiera z tego samego menu.
- Testy przeciwnika wymyślonego przez Mistrza Gry są ograniczane do jego poziomu, tak jak jego szansa trafienia.

Testy przeciwstawne wymagają Capability API 1.43 w zestawie dostarczanym jako pakiet.

<a id="rolled-against-the-targets-own-dc"></a>
#### Rzut przeciw własnej trudności celu

W niektórych systemach cel podcięcia albo groźby niczego nie rzuca. Działający wykonuje test przeciw liczbie zbudowanej z rzutu obronnego lub testu samego celu, a test ma cztery możliwe wyniki. Zapisz `defenderDc` zamiast `defender` albo `difficulty`. W walce, która odczytuje cztery wyniki, określ, co robi krytyczny sukces, przez `onCriticalWin`, a co krytyczna porażka, przez `onCriticalLoss`. Każdy klucz w tej części wymaga Capability API 1.862, także `value` i `damage`.

Ten przykład to podcięcie i groźba w stylu 2e. Karta ma rzuty obronne `reflex` i `will`, `combat.checks` ma `athletics` i `intimidation`, `frightened` jest stanem z `value`, walka odczytuje cztery wyniki, jak w [Cztery stopnie sukcesu](#four-degrees-of-success), a `combat.distance` jest ustawione, bo `reach` w Demoralize go potrzebuje:

```json
"contests": [
  {
    "id": "trip",
    "label": "Trip",
    "budget": "action",
    "strike": true,
    "attacker": { "checks": ["athletics"] },
    "defenderDc": { "save": "reflex" },
    "onWin": { "applies": [{ "condition": "prone" }] },
    "onCriticalWin": {
      "applies": [{ "condition": "prone" }],
      "damage": { "dice": "1d6", "type": "bludgeoning" }
    },
    "onCriticalLoss": { "appliesToActor": [{ "condition": "prone" }] }
  },
  {
    "id": "demoralize",
    "label": "Demoralize",
    "budget": "action",
    "reach": 30,
    "attacker": { "checks": ["intimidation"] },
    "defenderDc": { "save": "will" },
    "onWin": { "applies": [{ "condition": "frightened", "value": 1 }] },
    "onCriticalWin": { "applies": [{ "condition": "frightened", "value": 2 }] }
  }
]
```

Trudność to 10 plus premia celu do tego rzutu obronnego. Wojownik z Athletics +7 podcina cel z Reflex +5, więc trudność wynosi 15:

| Kość | Suma | Wynik | Co się dzieje |
| --- | --- | --- | --- |
| 18 | 25 | Krytyczny sukces | Cel upada na ziemię i otrzymuje 1d6 bludgeoning |
| 8 | 15 | Sukces | Cel upada na ziemię |
| 7 | 14 | Porażka | Nic |
| 1 | 8 | Krytyczna porażka | Wojownik upada na ziemię |

Suma 8 chybia o 7, co jest porażką, a naturalna 1 przesuwa wynik o jeden przedział w dół. Podcięcie to test `strike`, więc drugi atak w tej samej turze przyjmuje -5 z `multipleAttack`: kość 8 przy drugim ataku daje sumę 10, czyli porażkę. Dziennik wypisuje rzut i przedział: "Juno tries Trip on Ash-hound: 18 + 7 = 25 with Athletics against Reflex DC 15, Critical success: succeeds."

- **`defenderDc`** to `{ "save": <save id> }` albo `{ "check": <id in combat.checks> }`, z opcjonalnym `base` od 0 do 100 (10, gdy go pominięto). Trudność to `base` plus liczba celu dla tego rzutu obronnego lub testu w chwili testu przeciwstawnego. Jeśli cel nie ma liczby dla tego rzutu obronnego lub testu, przyjmuje się 0.
- **Co liczy trudność.** Liczą się modyfikatory stanów celu do tego rzutu obronnego lub testu, stałe liczby i wartości odczytane z jego karty przez `add`, a modyfikatory jednego rodzaju liczą się tak jak w [Liczby tego samego rodzaju](#numbers-of-one-kind). Nie liczy się nic, co należy do rzutu, bo cel żadnego nie wykonuje: kości dodane do rzutu, rzucanie dwa razy z zachowaniem lepszego lub gorszego wyniku, premia odłożona na po rzucie, osłona i oblanie rzutu obronnego bez rzucania.
- **Jedno z czterech.** Test przeciwstawny wskazuje jedno z `defender`, `difficulty`, `defenderDc` i `recoveryDc` (zob. [Pierwsza pomoc i leczenie, które nie podnosi zranienia](#first-aid-and-healing-that-spares-wounded)). `defenderDc` i `recoveryDc` są odrzucane w walce `dice-pool` lub `symbol-pool`, która nie ma sumy do ich osiągnięcia, oraz w teście z `pulls` lub `from`, który rzuca się przeciw trudności ucieczki z jego chwytu.
- **W walce z dwoma wynikami** działający wygrywa przy sumie, która osiąga trudność, tak jak przy `difficulty`. `ties` nie ma zastosowania.
- **W walce z czterema wynikami** (`attackRoll.outcomes` ustawione na `"resolution"`) test z `defenderDc`, `onCriticalWin` albo `onCriticalLoss` odczytuje przedziały `resolution.outcomes` według swojego marginesu nad trudnością, także przy naturalnej 20 albo 1. Oba przedziały sukcesu wygrywają, a oba przedziały porażki przegrywają. Test z `difficulty` bez żadnego z tych kluczy jest wygrywany lub przegrywany jak dawniej, bez przedziału.
- **`onCriticalWin`** przyjmuje te same klucze co `onWin` i wykonuje je zamiast `onWin` przy krytycznym sukcesie. Bez niego krytyczny sukces robi to, co mówi `onWin`.
- **`onCriticalLoss`** to `{ "appliesToActor": [...] }`: od jednego do ośmiu stanów, każdy `{ "condition", "rounds", "value" }`, z których wymagane jest tylko `condition`, nakładanych na działającego przy krytycznej porażce, z nim samym jako źródłem. Zwykła porażka niczego nie robi. Przy kimś, kto umiera, może też podać `raisesDying`.
- **Gdzie działają klucze krytyczne.** `onCriticalWin` i `onCriticalLoss` wymagają walki z czterema wynikami oraz testu rzucanego przeciw `defenderDc`, `difficulty` albo `recoveryDc`. Są odrzucane w walce z dwoma wynikami, w teście z `defender`, w którym rzuca cel, oraz w teście z `pulls` lub `from`.
- **Po rzucie.** Przedział jest odczytywany dopiero, gdy wszystkie zmiany po rzucie są wliczone, takie jak dodana odłożona premia albo zabrana kość. Ratunek, który zamienia nieudany wynik w sukces, daje zwykły sukces, nigdy krytyczny. Odłożona premia i kość liczona jako 20 przesuwają sumę jak każda inna zmiana, więc każda z nich może doprowadzić do krytycznego sukcesu.
- **`value`** we wpisie `applies` w `onWin`, `onCriticalWin` albo `appliesToActor` nakłada stan z tą liczbą, tak jak `applies` akcji (zob. [Stany z wartością](#conditions-with-a-value)). Stan musi deklarować `value`, a liczba nie może przekraczać jego `max`. Wpis `both.applies` można też zapisać jako `{ "condition": "frightened", "value": 2 }`, bez `rounds`. Samo id nadal tam działa.
- **`damage`** w `onWin` albo `onCriticalWin` to `{ "dice", "flat", "type" }`, z kośćmi, stałą kwotą albo obiema. Gdy blok wymienia `combat.damageTypes`, `type` musi być jednym z nich. Cel otrzymuje to jako jedną zwykłą kwotę, po stanach wyniku i odepchnięciu. Liczy się to, na co cel jest odporny, na co wrażliwy i na co niewrażliwy. To nie jest trafienie: nie otwiera chwili `hit`, nie uruchamia dodatku i nigdy nie jest podwajane przy krytycznym.
- **W menu** test pokazuje jedną szansę wygranej: sukces i krytyczny sukces razem. Przeciwnik prowadzony przez Engine waży wszystkie cztery wyniki: obrażenia, to, co nakłada każdy sukces, i to, co krytyczna porażka nałożyłaby na samego przeciwnika.
- **Dziennik** nazywa rzut obronny albo test, przeciw któremu rzucano test przeciwstawny, i jego trudność. W walce z czterema wynikami nazywa też przedział, etykietą nadaną przez twój zestaw zasad.

<a id="creatures-and-opponents"></a>
## Stworzenia i przeciwnicy

Te sekcje opisują przeciwników, z którymi toczy się walka, zarówno zapisanych, jak i wymyślonych.

<a id="creatures-a-bestiary-a-fight-reads"></a>
### Stworzenia: bestiariusz odczytywany przez walkę

Katalog deklarujący `"holds": "creatures"` zawiera przeciwników zamiast wierszy karty. Nie zasila żadnej listy, selektor edytora karty nigdy go nie oferuje, a wszystkie liczby są zapisane w kluczach już zadeklarowanych przez blok `combat`. Wymaga bloku `combat` i skali `threat`, ponieważ stworzenie należy do jednego z twoich poziomów.

```json
{
  "id": "road_trouble",
  "label": "Road trouble",
  "holds": "creatures",
  "filters": [{ "id": "tier", "label": "How bad", "type": "text" }],
  "entries": [
    {
      "id": "rust-jackal",
      "label": "Rust Jackal",
      "summary": "A lean thing that lives on the metal roads.",
      "filters": { "tier": "Pack trouble" },
      "creature": {
        "health": { "dice": "3d6" },
        "defense": 6,
        "initiativeModifier": 1,
        "speed": 16,
        "abilities": { "brawn": 1, "wits": 0, "heart": -1 },
        "tier": "pack",
        "actions": [
          {
            "id": "bite",
            "name": "Bite",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d6", "flat": 1, "type": "cut" },
            "reach": 2
          },
          {
            "id": "worry",
            "name": "Worry",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d4", "type": "cut" },
            "applies": [{ "condition": "shaken", "duration": { "rounds": 2 } }]
          },
          {
            "id": "snap_and_worry",
            "name": "Snap and worry",
            "budget": "act",
            "sequence": [
              { "action": "bite", "times": 1 },
              { "action": "worry", "times": 1 }
            ]
          }
        ]
      }
    }
  ]
}
```

Poniższe klucze służą do zapisania stworzenia jako zwykłych liczb. Stworzenie zapisane we własnych pojęciach zestawu zasad, jako `sheet`, pobiera zamiast tego `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` i `hardness` z tej karty (zob. "Stworzenie zapisane we własnych pojęciach zestawu zasad" poniżej).

- `health`: liczba lub `{ "dice": "3d6", "flat": 2 }` rzucane raz przy tworzeniu walki. Prognoza odczytuje średnią, więc menu nigdy nie obiecuje wyniku kości, której nikt nie rzucił.
- `defense`, `initiativeModifier`, `speed`: wartość, przeciw której wykonuje się atak, dodatek do inicjatywy (albo, gdy inicjatywą rzuca się jako pulą, liczba rzucanych kości) i odległość ruchu w turze we własnej jednostce odległości.
- `abilities` i `saves`: klucze odpowiadają identyfikatorom cech i rzutów obronnych zadeklarowanych na karcie. Niewskazany rzut obronny ma wartość zero.
- `checks`: co stworzenie dodaje w teście przeciwstawnym, z kluczami będącymi identyfikatorami `combat.checks`. Niewskazany test ma wartość zero. Capability API 1.43.
- `soak`: tylko w walce `dice-pool` – co stworzenie pochłania: `all` dla dowolnych obrażeń, `byKind` dla rodzaju twojego toru zdrowia. Capability API 1.47.
- `hardness`: gdy inicjatywa jest liczbą przesuwaną atakami, cios wydający, którego kości są poniżej tej wartości, nic nie robi. Capability API 1.56.
- `speeds` i `hover`: jak porusza się poza chodzeniem (zobacz Inne sposoby poruszania się, w sekcji Pozycje). Capability API 1.113.
- `shield: true`: ma zajęte ręce, więc alternatywa `twoHanded` akcji nie obowiązuje. Capability API 1.102.
- `size`: jeden z `combat.sizes`, według identyfikatora, odczytywany przez `maxSizeAbove` testu przeciwstawnego (zobacz Rozmiary i trudności uwolnienia się). Capability API 1.103.
- `type` i `tags`: jeden z `combat.creatureTypes.types` i do ośmiu jego `tags`, według identyfikatorów, odczytywane przez testy celu (zobacz Typy stworzeń i testy celu). Capability API 1.168.
- `resist`, `vulnerable`, `immune`: typy obrażeń, dopasowywane bez wielkości liter i sprawdzane względem `combat.damageTypes`, jeśli jakieś deklarujesz. Wpis `resist` lub `immune` może też określać, co się przez niego przebija, `{ "type": "tearing", "except": ["silver"] }`: cios bronią-przedmiotem z jednym z tych tagów przedmiotów jest przyjmowany bez zmian (Capability API 1.55, zobacz [Broń w walce](ruleset-items.md#weapons-in-a-fight)), podobnie jak akcja, której `damage.qualities`, albo wpis katalogu, którego `mechanics.qualities` wskazuje jeden z nich (Capability API 1.101). `conditionImmunities` wskazuje twoje własne stany albo tor odczytywany przez twoje `combat.levels` (Capability API 1.115).
- `tier`: szczebel `combat.threat`, do którego należy stworzenie.
- `loot` (Capability API 1.63): identyfikator tabeli łupów losowanej za nie po wygranej walce (zobacz [Łupy](ruleset-items.md#loot)).
- `inventory` (Capability API 1.795): co stworzenie może mieć przy sobie na początku walki, do 16 wierszy. Każdy wiersz wskazuje jeden z twoich przedmiotów (`item`, jako `<catalog>/<entry>`) albo jedną z twoich tabel łupów (`table`), z `chance` (na sto, domyślnie 100) i `count` (liczba albo kości, domyślnie 1; tyle razy wykonuje się rzut z tabeli). Wskazanie w `item` czegoś, co nie jest jednym z twoich przedmiotów, na przykład zaklęcia, jest odrzucane. W walce używa tego, czego może: stworzenie z `sheet` używa swoich przedmiotów tak jak członek drużyny, a zwykły blok statystyk używa przedmiotu, którego `use` zużywa go przy użyciu i nie odczytuje żadnych danych użytkownika (mikstura, olej). To, co mu zostanie, upuszcza po pokonaniu, obok swojego `loot`; jeśli ucieknie, zabiera to ze sobą. Mistrz gry może zamiast tego dać przeciwnikowi własny ekwipunek (`carrying` w starciu), który zastępuje te wiersze.
- `traits`: krótkie pary nazwy i tekstu pokazywane Mistrzowi Gry. Nigdy nie są rozstrzygane, więc wszystko zawierające liczby należy do akcji.
- `signaturePoints`: punkty zwracane na początku własnej tury, wydawane na akcje `signature`.
- `riders`: do czterech, to samo co `rider` wpisu katalogu, zapisane w bloku. Każdy ma postać `{ "id": "pack", "name": "Pack", "on": "hit", "oncePer": "turn" | "round" | "own-turn", "amount": { "dice": "1d6" } }`, z opcjonalnym `type`, opcjonalnym `when` i opcjonalnym `actions` wskazującym własne akcje bloku, przy których działa. Dodatkowy efekt bloku nie odczytuje list karty, więc nie ma dwóch kluczy: `sources` i `requires`. Stworzenie zapisane jako karta otrzymuje efekty dodatkowe ze swoich list, dokładnie jak postać.
- `actions`: do szesnastu (do dwunastu przed Capability API 1.754), każda z własnym `id`. Akcja zawiera to, co ręcznie napisany blok statystyk (`toHit`, `autoHit`, `damage`, `save`, `applies`, `targetCount`, `reach`, `range`, `area`), oraz poniższe klucze. `reach` określa zasięg uderzenia, `range` zasięg rzutu lub strzału, a `area` kształt obszaru działania, wszystko we własnej jednostce odległości; `range` może być zwykłą liczbą albo `{ "normal": 30, "long": 120 }`, gdy dalszy zasięg wiąże się z karą, a `area` ma postać `{ "shape": "burst" | "cone" | "line" | "box" | "wall", "size": n, "friendlyFire": false }` (zob. Pozycje; `wall` wymaga `zone`):
  - `uses`: `{ "per": "encounter" | "day", "count": n }`. Po wyczerpaniu użyć akcja znika z menu.
  - `recharge`: `{ "dice": { "count": 1, "sides": 6 }, "from": 5 }`. Na początku walki jest dostępna, użycie ją zużywa, a na początku własnej tury stworzenia wykonuje rzut: `from` lub więcej przywraca ją. Dziennik zapisuje kości w obu przypadkach.
  - `damage.alternatives` (Capability API 1.102): do czterech wielkości zadawanych zamiast pierwszej, każda jako `{ "when": ..., "dice": "1d10", "flat": 3 }`; wygrywa pierwsza spełniona. Typ, klauzule i cechy pozostają własne akcji. `"when": "twoHanded"` obowiązuje, chyba że stworzenie ma `"shield": true`, co odpowiada "lub 8 (1d10 + 3) obrażeń ciętych przy użyciu oburącz" z 5e; `"when": { "selfHealthAtMost": 0.5 }` obowiązuje, dopóki jego zdrowie wynosi najwyżej taką część maksimum, co odpowiada "lub 5 (2d4) obrażeń kłutych, jeśli rój ma połowę punktów życia lub mniej". Prognoza w menu i sam cios odczytują to w bieżącym stanie.
  - `sequence`: inne akcje tego samego bloku, po kolei, każda z własnym celem. **Tak zapisuje się stworzenie uderzające dwa razy w jednej akcji.** Jeden budżet opłaca całą sekwencję. Sekwencja nie ma własnego ataku ani obrażeń i nie może wskazywać innej sekwencji.
  - `actions` i `lighter` (Capability API 1.856): `actions` to, ile ze swojego budżetu zużywa jedno użycie, liczba całkowita od 1 do 10 (jeden po pominięciu), a `lighter: true` sprawia, że jej ataki przyjmują kroki `lighter` z `combat.attackRoll.multipleAttack`. Sekwencja jest opłacana raz, przez własną wartość `actions`, a nazwane przez nią akcje nie są wyceniane ponownie. Akcja `free`, `signature` lub `lair` nie zużywa budżetu, więc nie przyjmuje `actions`. Zobacz [Późniejsze ataki i akcje kosztujące więcej](#later-attacks-and-actions-that-cost-more).
  - `signature`: `{ "cost": n }`, opłacane własnymi punktami stworzenia zamiast budżetu i dostępne tylko podczas działania kogoś innego: walka oferuje je w oknie między turami (zob. Okna).
  - `reaction`: ten sam obiekt co `mechanics.reaction` wpisu katalogu (zob. Okna): akcji nie ma w menu żadnej tury, a zamiast tego jest oferowana w chwili, którą wskazuje. Reakcja nie jest jednocześnie akcją specjalną i żadna sekwencja nie może jej zawierać.
  - `self: true`: działa na samo stworzenie, a nie na kogoś innego, więc nie przyjmuje `targetCount` ani `area`. Oba wymagają Capability API 1.46. Parry jest jednym i drugim, ze stanem `parrying`, który dodaje 2 do obrony:

    ```json
    {
      "id": "parry",
      "name": "Parry",
      "budget": "reaction",
      "self": true,
      "reaction": { "on": "hit" },
      "applies": [{ "condition": "parrying", "duration": { "rounds": 1 }, "endsAfter": "attacked" }]
    }
    ```
- Rzut obronny wymaga trudności na samej akcji: `save.difficulty` dla rzutu wymuszanego przez akcję lub `saveDifficulty` dla stanu kończonego rzutem obronnym, gdy akcja nie ma własnego rzutu. Akcja bloku jest zapisywana zwykłymi liczbami nawet u stworzenia z kartą, więc liczba należy do akcji. Własny rzut obronny składnika może pominąć `difficulty` i skorzystać z tej samej liczby.
- `damage.plus` to ta sama lista składników co `plus` wpisu katalogu, odczytywana identycznie: `"damage": { "dice": "1d6", "flat": 2, "type": "piercing", "plus": [{ "dice": "1d4", "type": "fire" }] }` to ugryzienie z osobną ilością obrażeń od żaru, osobno redukowaną przez odporność i osobno podwajaną.

Akcja stworzenia może przywracać punkty życia przez `heal` (kości, stała wartość lub oba), najwyżej do maksimum celu. `targets: "ally"` sięga własnej strony, łącznie z samym stworzeniem; `targets: "any"` sięga obu stron. Bez `targets` sięga drugiej strony. Te klucze wymagają Capability API 1.121. Leczenie nie zawiera `damage`, `toHit`, `save` ani `area`; akcja z `targets` nie może jednocześnie mieć `self` ani `sequence`, a sekwencja nie może mieć ani `heal`, ani `targets`. Healing Touch devy wygląda tak:

```json
{
  "id": "healing_touch",
  "name": "Healing Touch",
  "budget": "action",
  "heal": { "dice": "4d8", "flat": 2 },
  "targets": "ally",
  "uses": { "per": "day", "count": 3 }
}
```

`spellcasting` stworzenia (Capability API 1.123) rzuca zaklęcia z katalogu bez wydawania komórek ani punktów, chyba że wskazuje `slots` (Capability API 1.642, zob. [Akcje stworzeń](ruleset-mechanics.md#creature-actions)). Jego `saveDifficulty` i `toHit` dostarczają liczb zaklęcia; stworzenie z `sheet` może je pominąć, aby użyć liczb rzucania zaklęć ze swojej karty. Zwykłe stworzenie musi podać każdą liczbę potrzebną jego zaklęciom. Każde `entry` wskazuje istniejący wpis katalogu z `mechanics`. Pominięte `uses` oznacza użycie bez ograniczeń (przy `slots` tylko dla zaklęć poziomu 0); `level` to poziom rzucenia dla skalowania `perCostStep`, a po pominięciu poziom bazowy wpisu. Wpis nadal dostarcza budżet, cele, koncentrację, reakcje, obszary i przywołania. Listę driady można zapisać w ten sposób; te identyfikatory zaklęć są przykładowe i muszą zostać dostarczone w katalogu `spells`:

```json
"spellcasting": {
  "saveDifficulty": 14,
  "spells": [
    { "entry": "spells/druidcraft" },
    { "entry": "spells/entangle", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/goodberry", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/barkskin", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/pass-without-trace", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/shillelagh", "uses": { "per": "day", "count": 1 } }
  ]
}
```

Dla sabatu wiedźm dodaj `"coven": { "id": "marsh_hags", "size": 3, "within": 30 }` obok `spells` oraz `"coven": true` przy każdym wspólnym zaklęciu. Te zaklęcia są oferowane tylko wtedy, gdy co najmniej trzech stojących uczestników walki po stronie rzucającego ma ten identyfikator sabatu, każdy w odległości 30 jednostek odległości zestawu od rzucającego, mierzonej zwykłą odległością pól. Bez planszy liczą się wszyscy stojący członkowie. Użycia każdego zaklęcia stanowią jedną pulę wspólną dla sabatu, kluczowaną identyfikatorem sabatu i wpisem. Blok sabatu wymaga zaklęcia sabatu, a zaklęcie sabatu wymaga bloku; zduplikowane wpisy są odrzucane. Stworzenie zaproponowane przez Mistrza Gry traci `spellcasting` przy przycinaniu, bo skala zagrożenia nie może ograniczyć listy zaklęć.

Testowa kopia 5e w aplikacji Engine, `docs/development/ruleset-5e-2014.example.json`, zawiera bestiariusz pięciu ręcznie napisanych stworzeń, obejmujących sekwencję, odnowienie, rzut obronny ze stanem, odporności i niewrażliwości, ograniczone użycia, punkty akcji specjalnych i jedno stworzenie zapisane jako karta. Pełny bestiariusz SRD znajduje się w pliku `catalogs/creatures.json` oficjalnego [pakietu 5e (SRD 5.1)](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014).

#### Stworzenie zapisane we własnych pojęciach zestawu zasad

Nie musisz zapisywać stworzenia zwykłymi liczbami. Nadaj mu zamiast tego `sheet` o dokładnie takim kształcie jak karta postaci, a walka zbuduje je jak członka drużyny: zdrowie, obrona, rzuty obronne, inicjatywa, szybkość oraz każdy atak i zdolność z list wynikają z twoich własnych formuł karty. Użyj tego w zestawie zasad, w którym przeciwnicy mają te same cechy, umiejętności i listy co postacie. Toll Warden z Ember Roads:

```json
{
  "id": "toll-warden",
  "label": "Toll Warden",
  "creature": {
    "tier": "pack",
    "traits": [{ "name": "Knows the road", "text": "It will not follow anyone past the last milestone." }],
    "sheet": {
      "abilities": { "brawn": 2, "wits": 1, "heart": 1 },
      "skills": { "sway": "trained" },
      "fields": { "calling": "Hauler", "toughness": 3 },
      "lists": {
        "gear": [{ "name": "Toll hook", "swing": "brawn", "damage": "1d6", "harm": "cut" }],
        "knacks": [{ "name": "Hold the Line", "_catalog": "knacks/hold-the-line" }]
      }
    }
  }
}
```

- **Każda część jest opcjonalna**: `abilities`, `skills`, `saves`, `bonuses`, `fields` i `lists`, z kluczami będącymi identyfikatorami zadeklarowanymi na karcie. Wszystko pominięte przyjmuje własną wartość domyślną karty, dokładnie jak na pustej karcie postaci. Grit strażnika wynosi 9, ponieważ `grit_max` dodaje 4, jego Toughness i Brawn; Guard wynosi 7 z podobnego powodu.
- **Każda liczba ma jedno źródło.** Stworzenie z kartą nie podaje jednocześnie `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` ani `hardness`; jeśli to zrobi, Engine odrzuca plik. Może nie mieć żadnych własnych `actions`, ponieważ jego działania wynikają z list. Stworzenie bez karty nadal podaje pierwsze trzy wartości i co najmniej jedną akcję.
- **Jest sprawdzane jak autorskie dane, którymi jest.** Każdy identyfikator musi być zadeklarowany na karcie, umiejętność lub rzut obronny musi należeć do oferowanych dla niego poziomów biegłości, pole, wynik, premia lub kolumna muszą zawierać deklarowany typ wartości (liczbę całkowitą w zakresie, jedną z dopuszczalnych wartości itd.), a lista nie może przekraczać limitu wierszy. Nie ma części `live`, ponieważ wydatki stworzenia przechowuje walka.
- **Wiersz może pochodzić z katalogu.** `_catalog: "<catalog>/<entry>"` wskazuje wpis, z którego wybrano wiersz, tak jak na karcie postaci; tam walka odczytuje koszt i działanie wiersza. Katalog musi zasilać tę listę. Jeśli jest zapisany wewnątrz definicji, musi zawierać wpis; jeśli ma osobny plik, wiersz wskazujący nieobecny w nim wpis niczego stworzeniu nie daje. Katalogi wskazywane przez karty bestiariusza są ładowane do walki razem z bestiariuszem.
- **Informacje wpisu obok karty nadal się liczą**: `tier`, `traits`, `actions`, `signaturePoints`, `riders`, `resist`, `vulnerable`, `immune`, `conditionImmunities` i każdy inny klucz, którego karta nie zastępuje.
- **Płaci z własnych pul.** Zaczynają pełne, wydaje je na działania z list i otrzymuje droższe warianty płacenia (zaklęcie z wyższej komórki) dokładnie jak członek drużyny, niezależnie od tego, czy decyduje Engine czy Mistrz Gry. Hold the Line strażnika kosztuje go Luck.
- **Przy torze ran jego zdrowiem jest tor.** Cios zaznacza własny tor stworzenia według `damageKinds`, po uwzględnieniu jego `resist`, `vulnerable` i `immune`, więc stworzenie niewrażliwe na dany rodzaj obrażeń nie otrzymuje od niego znacznika.
- **Nadal jest przeciwnikiem.** Przy zerze wypada z walki zamiast umierać, nigdy nie wykonuje rzutów przeciw śmierci, ekran pokazuje to samo co zawsze dla przeciwnika i nic z jego karty, a jego wydatki nie są nigdzie zapisywane z powrotem, nawet gdy postać ma to samo imię.
- **Karta nie dająca żadnego zdrowia** jest pomijana w walce; dziennik początkowy podaje powód. Nie dołącza do walki jako stworzenie, którego nikt nie może zranić.
- Warstwa usuwająca wartość z jednego z pól wyliczeniowych nigdy nie odbiera stworzenia, które jej używa: gdy warstwa jest aktywna, pole przyjmuje dla stworzenia wartość domyślną, dokładnie jak u postaci, i stworzenie nie jest z tego powodu odrzucane.
- Mistrz Gry też może wymyślić stworzenie z kartą; jest ono ograniczane do swojego poziomu (zob. Przeciwnicy, których nikt nie napisał).
- Pakiet dostarczający takie stworzenie deklaruje Capability API 1.34.

Toll Sergeant z testowej kopii 5e robi to samo na karcie d20: jego Klasa Pancerza, punkty wytrzymałości, rzuty obronne i dwa zamachy na akcję wynikają z własnych pól i listy ataków.

#### Przeciwnicy, których nikt nie napisał

Gdy Mistrz Gry wymyśla przeciwnika, Engine dopasowuje propozycję do skali `threat` przed jakimkolwiek rzutem: zdrowie do przedziału poziomu, obronę, premię trafienia i trudności rzutów obronnych do najwyżej dwóch powyżej wartości poziomu, a obrażenia zmniejsza, aż najlepsza runda stworzenia (najsilniejsza sekwencja lub pojedyncza akcja, mierzona wobec jednego celu) mieści się w `damagePerRound` poziomu. Aby zmniejszyć obrażenia, Engine najpierw zmniejsza liczbę kości, potem stałą premię, następnie usuwa uderzenie z sekwencji, a dopiero potem zmniejsza rozmiar kości. Nigdy nie zmniejsza obrażeń do zera. Nieistniejące w zestawie zasad nazwy są usuwane: nieznane typy obrażeń, stany i rzuty obronne oraz wszystko poza pierwszymi sześcioma akcjami. Niezadeklarowany poziom wraca do najniższego szczebla skali. Każda zmiana wraca jako zwykłe zdanie, by dziennik mógł opisać działanie.

Wymyślone stworzenie też można zapisać jako `sheet`, tak samo jak stworzenie bestiariusza; tak wymyślony mag otrzymuje komórki i zaklęcia. Mistrz Gry widzi identyfikatory karty i dozwoloną zawartość każdego, listy odczytywane przez walkę oraz nazwy oferowane dla nich przez katalogi, więc wskazuje zaklęcie nazwą zamiast opisem: wiersz wskazujący wpis katalogu, niezależnie od wielkości liter, staje się tym wpisem, a własne wartości Mistrza Gry (np. przygotowanie zaklęcia) są nakładane na wierzch. Kartę odczytuje się tolerancyjnie, ponieważ napisał ją model: nieznana nazwa jest usuwana, wartość dopasowywana do pola lub kolumny, a liczby zapisane obok karty nie są używane.

Wymyślone stworzenie niebędące bossem jest ograniczone do tego, co otwiera przed nim zestaw zasad. Filtr katalogu z `startFrom` wskazuje pole karty porządkujące wpisy (lista zaklęć pakietu 5e według `class`), a stworzenie zachowuje tylko wpisy, których filtr pasuje do jego własnej wartości tego pola, według tych samych reguł dopasowania, których używa selektor. Czarownik nie ma więc całej listy zaklęć, a stworzenie bez klasy nie otrzymuje nic z katalogu uporządkowanego według klasy. Pozostawione wybory są następnie uzupełniane bez ponownego pytania Mistrza Gry: dla każdej listy, której wiersze liczą się dopiero po wybraniu (`onlyWhen` źródła zdolności bojowych), spośród dostępnych i możliwych do opłacenia z własnych pul wpisów uzupełnia się dla każdej puli niewielką liczbę wpisów (więcej dla bardziej kompetentnego stworzenia), podobnie jak działania dostępne dowolnie. Dobór zależy od temperamentu i kompetencji, tych samych co w walce: stworzenie opiekuńcze lub wspierające sięga po to, co wspomaga jego stronę, lekkomyślne po obrażenia, metodyczne lub cierpliwe po ograniczanie wroga; im większa kompetencja, tym większa szansa na reakcję, kontrę lub coś innego zmieniającego turę. Losowanie używa ziarna samej walki, więc ta sama walka zawsze uzupełnia tak samo. Wiersz wskazany przez Mistrza Gry z takiej listy liczy się jako wybrany.

Lista, której źródło zdolności bojowych ma `invented: false`, jest pomijana w tym, co Mistrz Gry widzi dla wymyślonej karty, a wiersze wpisane do niej są odrzucane, bez względu na to, czy to boss, wraz ze zdaniem, które je wymienia.

Mistrz Gry może opisać bossa w całości, łącznie z wyjątkami od twoich zasad. Na tym etapie Engine nie usuwa z bossa niczego poza listą z `invented: false` i niczego nie uzupełnia.

Następnie oba rodzaje wymyślonych stworzeń są ograniczane do swojego poziomu:

- Zdrowie trafia do przedziału poziomu przez jedyne pole, z którego jest odczytywane: maksimum puli jest tym polem albo `sum` zawierającym dokładnie jedno pole (maksimum punktów wytrzymałości w 5e, Toughness w Ember Roads). Formuła zdrowia bez takiego pojedynczego pola pozostaje zapisana bez zmian, a dziennik o tym informuje. Engine nigdy nie zmienia długości toru ran.
- Po utworzeniu stworzenia obrona, premia trafienia i trudności rzutów obronnych są ograniczane do wartości poziomu plus dwa, a obrażenia zmniejszane, aż najlepsza runda mieści się w `damagePerRound` poziomu, z uwzględnieniem największej możliwej do opłacenia ceny. Engine najpierw zmniejsza dodatkowy efekt droższych wariantów, potem liczbę kości, stałą premię, liczbę uderzeń i dopiero na końcu rozmiar kości.

Twój własny bestiariusz nigdy nie jest ograniczany. To napisane przez ciebie dane, więc Engine przyjmuje je w zapisanej postaci.

#### Stworzenia spotykane w dziczy

Capability API 1.863 dodaje trzy klucze dla losowych spotkań na mapie świata gry, podczas których drużyna
napotyka stworzenia danej krainy na drogach i w dziczy. Engine sprawdza te klucze przy imporcie zestawu
zasad. Losowych spotkań, które je odczytują, nie ma jeszcze w tej wersji, więc na razie klucze tylko
przygotowują na nie twój bestiariusz. Zestaw zasad używający któregokolwiek z nich deklaruje 1.863.

Mapa świata nadaje każdemu obszarowi poziom niebezpieczeństwa od 1 do 30: niski tam, gdzie zaczyna się
gra, wyższy w jej surowych, odległych zakątkach. `combat.threat.wildLevels` określa, którym poziomom
twojej drużyny odpowiada ten zakres, jako `[lowest, highest]`. Zestaw zasad 5e zapisałby `[1, 20]`.
Bez tego klucza Engine użyje najniższego i najwyższego `byLevel` z twojego budżetu spotkania albo
zakresu od 1 do 20, jeśli nie masz budżetu.

Każde stworzenie może wskazać, gdzie żyje:

```json
"creature": { "tier": "pack", "habitats": ["forest", "swamp"], "…": "…" }
```

Krainy to `grassland`, `forest`, `desert`, `snow`, `swamp`, `mountain`, `coast`, `ruins`,
`underground` i `urban`. Stworzenie z `habitats` będzie spotykane tylko w podanych krainach. Stworzenie
bez nich będzie spotykane wszędzie tam, gdzie nie żyje żadne stworzenie wskazujące daną krainę.

Zapisz `"wild": false` przy stworzeniu, które nigdy nie powinno być spotykane losowo, takim jak
złoczyńca przygotowany na konkretną scenę lub postać, w którą zaklęcie kogoś przemienia. Stworzenie
z `legendaryResistance`, `lairInitiative` lub `signaturePoints` liczy się jako boss i również nigdy
nie jest spotykane losowo.

<a id="positions-a-fight-on-a-board"></a>
## Pozycje: walka na planszy

Walka odbywa się bez planszy (w teatrze wyobraźni), dopóki blok nie określi rozmiaru jednego pola planszy. Zadeklaruj `distance`, by można było walczyć na siatce; wtedy ruch, zasięg, obszary, linia widzenia, osłona i uderzenia w odchodzących nabierają znaczenia. Każda z tych wartości jest twoją liczbą; Engine dostarcza wyłącznie planszę.

```json
"distance": { "label": "ft", "perCell": 5 },
"ranged": { "long": "disadvantage", "adjacentFoe": "disadvantage" },
"cover": { "bonus": 2, "threeQuarters": 5, "saves": ["dex_save"], "creatures": true },
"opportunity": { "budget": "reaction" }
```

Ember Roads deklaruje jedną linię i nic więcej – właśnie o to chodzi: reszta nie jest wymagana.

```json
"distance": { "label": "paces", "perCell": 2 }
```

**Pole.** `distance.perCell` określa, ile TWOICH jednostek odpowiada polu, a `label` jest nazwą jednostki. Używa jej każda odległość w bloku `combat`: `economy.movement`, `speed` stworzenia, `reach` i `range` broni oraz `reach` i `range` akcji stworzenia. Katalog z własnym `units.distance` przelicza własne `mechanics.range` i `area.size` swoim `perCell`; katalog bez niego używa tej definicji. Dodatnia odległość jest zaokrąglana do najbliższego pola i nigdy do zera, więc każda ustawiona odległość to co najmniej jedno pole. Zero nie jest krótką odległością, lecz zachowuje własne znaczenie: `mechanics.range` równe 0 oznacza siebie lub dotyk (a dotyk innej osoby sięga sąsiedniego pola), zaś 0 w kolumnie `reach` lub `range` broni oznacza brak tego rodzaju zasięgu w wierszu.

**Czy walka odbywa się na planszy.** Dwa warunki muszą być spełnione: blok deklaruje `distance`, a gra gracza używa stylu walki Tactical. W stylu Turn-based lub zestawie zasad bez `distance` walka pozostaje teatrem wyobraźni: każdy może celować w każdego i Engine pomija reguły z tej sekcji. W stylu Narrated Engine nie rozpoczyna walki według zestawu zasad: mistrz gry opisuje walkę w fabule, a twój blok `combat` niczego nie rozstrzyga.

**Które style może wykorzystywać gra.** Aby ustalić, które pasują do twoich zasad, zobacz [Wybierz rodzaje walki dla swojego zestawu zasad](ruleset-design-guide.md#choose-the-combat-types-for-your-ruleset). `combat.styles` wskazuje identyfikatory stylów walki, które może wykorzystywać gra z twoim zestawem zasad: `classic`, `tactical`, `cya` (**Choose Your Action**), `narrated` lub styl zarejestrowany przez klienta (do 8, każdy raz, w tym co najmniej jeden z czterech wbudowanych). Po pominięciu oferowane są wszystkie style obsługiwane przez twoje zasady. `cya` liczy się tylko w zestawie zasad z blokiem `cya` (zobacz [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights)). Zestaw zasad z tym blokiem zawsze oferuje ten styl, niezależnie od tego, czy wymienia go `styles`, a zestaw z tym blokiem bez bloku `combat` oferuje `cya` i `narrated`. Styl `classic` to ten, który aplikacja nazywa **Turn-based**. Zestaw zasad, którego reguły wymagają planszy (obszary, zasięg, osłona, flankowanie), podaje `"styles": ["tactical"]`: kreator **New game** (nowa gra) i ustawienia gry oferują wtedy tylko Tactical, więc jej walki zawsze mają pozycje. Gra zapisana wcześniej ze stylem, którego nie wymieniasz, używa pierwszego wymienionego stylu, który klient potrafi narysować (pierwszego wymienionego stylu wbudowanego, jeśli klient nie ma wymienionego stylu rejestrowanego), a gry nie można utworzyć ani przełączyć w ustawieniach na pominięty styl. Trwająca już walka zachowuje styl, w którym się rozpoczęła. Lista obowiązuje niezależnie od tego, czy reżyser walki jest włączony, więc ogranicza także własne bitwy Turn-based i Tactical aplikacji Marinara z twoim zestawem zasad. Zestaw używający `styles` wymaga Capability API 1.379 albo 1.878, gdy jedynym wymienionym stylem wbudowanym jest `narrated`, albo 1.882, gdy wymienia `cya`. Wymień `narrated`, jeśli twój zestaw ma zostawiać graczom ten wybór.

```json
"combat": {
  "kind": "attack-vs-defense",
  "styles": ["tactical"],
  "distance": { "label": "feet", "perCell": 5 }
}
```

**Co widzi gracz.** Plansza jest rysowana z terenem stylu taktycznego. Każde pole jest przyciskiem dostępnym wskaźnikiem lub strzałkami i opisuje, czym jest, kto na nim stoi oraz jak wpłynąłby na nie twój bieżący wybór. Ruch podświetla pola oferowane przez menu, każde z kosztem W TWOJEJ JEDNOSTCE, rysuje trasę i oznacza bursztynowo każde pole, którego trasa wywołałaby uderzenie, podając napastników pod planszą. Opcja wymagająca celu jednocześnie podświetla dozwolone osoby na planszy i liście. Opcja z `area` jest kierowana na pole, a pole pod wskaźnikiem wskazuje objęte osoby, w tym sojuszników. Pozostały ruch jest pokazywany obok budżetów, ponownie w twojej jednostce. Ekran niczego z tego nie mierzy: każde pole, koszt, trasa, cel i punkt celowania przychodzą z serwera.

<a id="movement-and-walking-that-costs-an-action"></a>
### Ruch i chodzenie kosztujące akcję

**Ruch.** Przydział na turę to `economy.movement` członka drużyny albo własne `speed` stworzenia, podzielone przez `perCell` i zaokrąglone W DÓŁ, zawsze co najmniej jedno pole, jeśli ruch jest w ogóle możliwy. Odnawia się na początku własnej tury posiadacza i można go wydawać przed akcjami, między nimi i po nich: ruch, uderzenie, kolejny ruch. Przy `economy.movementCosts` tura zaczyna się bez przydziału ruchu, który trzeba kupić (zob. **Chodzenie, które kosztuje akcję** niżej). Wejście na pole kosztuje jeden lub więcej na trudnym terenie. Osiem kierunków kosztuje tyle samo, ponieważ tak gra się na siatkach stołowych, dla których powstał ten system. Można przejść przez sojusznika, ale nie można zatrzymać się na zajętym polu. Nie można przejść przez przeciwnika, wejść na zablokowane pole ani ściąć narożnika między dwoma zablokowanymi polami.

**Chodzenie, które kosztuje akcję** (Capability API 1.864). Bez tego klucza każda tura zaczyna się z całym przydziałem chodzenia, a `dash` dodaje kolejny. System, w którym poruszanie się zużywa jedną z akcji tury, zapisuje `movementCosts` w `combat.economy`:

```json
"economy": {
  "budgets": [{ "id": "action", "label": "Action", "per": "turn", "count": 3 }],
  "movement": { "field": "speed" },
  "movementCosts": { "budget": "action" }
}
```

`budget` to budżet, z którego płaci się za chodzenie. Musi być jednym z `budgets` i mieć `per: "turn"`, żeby kupiony ruch nie przechodził na następną turę. Klucz wymaga też `economy.movement` i `combat.distance.perCell`, bo bez nich nie ma szybkości do kupienia ani planszy.

- Tura i walka zaczynają się bez ruchu do przejścia.
- Wybranie chodzenia dalej, niż zostało, kupuje pełną szybkość za 1 z tego budżetu, tyle razy, ile potrzeba chodzeniu, jednym wyborem. Nie ma osobnego przycisku. Cena jest płacona, gdy chodzenie się zaczyna, a chodzenie wstrzymane przez reakcję nie jest opłacane ponownie, gdy trwa dalej.
- Gdy posiadacz wybierze cokolwiek innego, co zużywa ten budżet (uderzenie, zaklęcie, wstanie), to, co zostało z chodzenia, przepada. Darmowe opcje, reakcje i wszystko opłacane z innego budżetu go nie kończą. To, co sama opcja przyznaje, na przykład `dash`, zostaje.
- Wstanie, wsiadanie na wierzchowca i zsiadanie kosztują 1 z tego budżetu i żadnego ruchu.
- Skakanie, ostrożne chodzenie, wydostawanie się i latanie w górę lub w dół to też ruchy. Każdy jest oferowany, gdy to, co zostało, pokrywa jego koszt albo gdy pokryłoby go kupienie szybkości, i kupuje to, czego potrzebuje, w ten sam sposób.
- Kupienie szybkości dodaje ruch dla wszystkich sposobów poruszania się naraz, także latanie i pływanie. Chodzenie, które je łączy, jest wyceniane według najszybszej szybkości.

Weźmy szybkość 25 na siatce pięciostopowej, w turze z trzema akcjami na otwartym terenie:

| Tura | Wydane akcje |
| --- | --- |
| Przejście 20 ft | 1 |
| Przejście 40 ft | 2 |
| Przejście 75 ft | 3 |
| Przejście 80 ft | Nieoferowane |
| Przejście 10 ft, uderzenie, przejście 10 ft | 3. Pozostałe 15 ft po pierwszym przejściu przepada przy uderzeniu, więc drugie przejście znów kupuje szybkość. |
| Trzy uderzenia | Żadne przejście nie jest oferowane |
| Przejście 25 ft, potem opcja kosztująca 2 | 3 |

`dash` przyznaje pełną szybkość za swój koszt. Zestaw zasad z kosztami chodzenia zwykle pomija `dash` w `standard`. Stan, który przyznaje `dash` z własnego budżetu, to sposób zapisania dodatkowej akcji, którą można wydać tylko na ruch.

Na planszy każde pole, do którego dosięga pozostały budżet, jest podświetlone z odległością. Pole, które kosztuje akcje, dodaje "1 action" albo "2 actions" i jest rysowane przyćmionym odcieniem. Dziennik walki dodaje "(spends 2 actions)" do chodzenia, które kupiło ruch.

<a id="other-ways-of-moving-and-flying"></a>
### Inne sposoby poruszania się i latanie

**Inne sposoby poruszania się** (Capability API 1.113). `speeds` stworzenia podaje, jak porusza się poza chodzeniem, `{ "fly": 60, "swim": 30, "climb": 30, "burrow": 20 }` w twojej jednostce, a `"hover": true` oznacza, że latający nie musi się ruszać, aby utrzymać się w powietrzu (wymaga szybkości `fly`). Wartości członka drużyny pochodzą z karty przez `economy.movementModes`, odwołania do wartości z takimi samymi kluczami, jak szybkość pływania z rasy albo szybkość lotu z zaklęcia; zero oznacza brak takiego sposobu poruszania się. `speed` i `economy.movement` pozostają chodzeniem. Na planszy:

- przydział ruchu to najszybszy sposób poruszania się, a każde przebyte pole odejmuje się od wszystkich sposobów naraz, więc stworzenie, które chodzi z szybkością 30 i lata z szybkością 60, może przejść 10, a potem przelecieć 40, ale nigdy nie przejdzie więcej niż 30;
- latający wchodzi za cenę jednego pola na każde pole, które nie jest lite, łącznie z wodą i stopniem dowolnej wysokości;
- pływający przekracza wodę za cenę jednego pola, a po lądzie chodzi;
- wspinający się pokonuje stopień dowolnej wysokości za cenę podłoża, na które wchodzi;
- szybkość kopania jest przekazywana Mistrzowi Gry, a na planszy działa jak chodzenie, bo plansza nie ma podłoża, w którym można drążyć tunele.

Każdy krok jest wykonywany najtańszym sposobem, który ma jeszcze dość zapasu. Walka bez planszy pomija te szybkości, a na uczestników, którzy tylko chodzą, nie ma to wpływu.

**Wysokość lotu** (Capability API 1.114). Na planszy, dla której zestaw podaje `combat.elevation.levelHeight` i `combat.distance.perCell`, latający otrzymuje opcje Fly up i Fly down w miejscu, w którym się znajduje, każdą kosztującą równowartość jednego poziomu lotu (poziom 5 stóp na polach 5-stopowych to jedno pole). Może wznieść się do 20 poziomów nad podłożem, nad którym się znajduje. Dopóki jest w powietrzu:

- tylko lata, pole na krok, nad wszystkim, co nie jest lite;
- odległość między nim a kimkolwiek innym to większa z odległości płaskiej i różnicy wysokości, więc miecz o zasięgu 5 stóp nie dosięgnie smoka 30 stóp w górze, a jego ugryzienie nie dosięgnie rycerza;
- ma przewagę wysokości nad każdym niżej, tak jak dałoby mu ją wzgórze;
- wyjście z zasięgu kogoś, dla kogo jest za wysoko, nie prowokuje uderzenia;
- powalony, przewrócony lub unieruchomiony do szybkości zero spada na podłoże pod sobą zgodnie z `falling`, chyba że ma `hover`.

Latający, który wlatuje na podłoże na swojej wysokości lub wyższe, ląduje tam, tak jak latający na ziemi może wlecieć na klif. Nie ma nowego klucza: Engine sprzed 1.114 trzyma latających na ziemi, więc pakiet polegający na wysokości deklaruje 1.114.

**W powietrzu** (Capability API 1.354). Na każdej planszy Engine śledzi, czy każdy latający jest w powietrzu: latający bez chodzenia lub z `hover` zaczyna w powietrzu; ten na ziemi startuje darmową opcją **Take off** (start), przez lot w górę lub krok możliwy tylko dzięki lotowi (nad wodą lub tam, gdzie lot jest tańszy niż chodzenie), a ląduje darmową opcją **Land** (lądowanie; tylko jeśli umie chodzić) lub gdy zostanie przewrócony, powalony lub unieruchomiony do szybkości zero, chyba że zawisa w powietrzu. Użycie opcji Fly down do dotarcia do ziemi pozostawia go w powietrzu na wysokości podłoża, dopóki nie wyląduje. Gdy jest w powietrzu, używa swojej grafiki lotu. Akcja stworzenia z `whileFlying` jest używana tylko w tym stanie (Capability API 1.787).

<a id="reach-range-and-areas"></a>
### Zasięg wręcz, zasięg dystansowy i obszary

**Zasięg wręcz i dystansowy.** Wiersz broni pobiera je z `combat.attacks[].reach` i `.range`, każde z kolumny tej samej listy lub tej samej liczby dla wszystkich wierszy:

```json
"attacks": [
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "toHit": { "ability": { "column": "ability" } },
    "damage": { "dice": { "column": "damage" } },
    "reach": { "column": "reach" },
    "range": { "normal": { "column": "range" }, "long": { "column": "long_range" } }
  }
]
```

Kolumna o wartości 0 oznacza brak danego rodzaju zasięgu w wierszu, dzięki czemu zwykły miecz może być na jednej liście z toporem do rzucania. Wiersz zupełnie bez zasięgu wręcz sięga jednego pola. Akcja stworzenia używa własnego `reach` lub `range`, a zdolność katalogu – `mechanics.range` (0 oznacza siebie lub dotyk, czyli jedno pole przy wskazaniu innej osoby).

Wiersz z OBU zasięgami jest bronią rzucaną: w zasięgu wręcz wykonuje atak wręcz, a dalej atak dystansowy. Poniższe zasady strzału nie dotyczą ataku wręcz. Bronią rzucaną można uderzyć przechodzącego przeciwnika, a łukiem nie.

Akcja stworzenia może też zawierać swój `area`, we własnej jednostce: `{ "shape": "cone", "size": 15 }`, z `"friendlyFire": false` chroniącym własną stronę. Dzięki temu broń oddechowa jest rzeczywistym stożkiem na planszy, a nie liczbą celów. Sekwencja nie ma własnego kształtu; mają go wskazywane akcje. Walka bez planszy ignoruje kształt i używa `targetCount`, więc ustaw oba klucze w akcji stworzenia, żeby obsługiwała oba przypadki.

**Jak daleko można posłać obszar.** Określa to `range`: kula rzucana na sto stóp ma zasięg 100 stóp. Bez zasięgu wybuch jest wyśrodkowany na własnym polu wykonawcy, a stożek lub linię można skierować na dowolne pole w obrębie rysowanej długości, ponieważ pole określa tu tylko kierunek. Dotyczy to zarówno `mechanics.area` wpisu katalogu, jak i stworzenia.

`ranged` określa karę za strzał ponad zwykłą odległość `normal` lub przy przeciwniku na sąsiednim polu. Każdy wariant to `"disadvantage"` albo `"normal"`; pominięcie bloku usuwa obie kary. Zamach nigdy nie jest strzałem, więc nie dotyczą go żadne z tych zasad, podobnie jak broni rzucanej użytej w zasięgu wręcz.

**Obszary.** `mechanics.area` wpisu staje się rzeczywistym kształtem na planszy, kierowanym na pole, a nie osobę; `targetCount` go nie dotyczy: to kształt określa liczbę objętych osób. Obejmuje wszystkich na polach, przyjaciół i wrogów, chyba że wpis podaje `"friendlyFire": false`.

```
burst, size 1, aimed at X        cone, size 3, aimed right      line, size 3, aimed right
. . . . .                        . . . .                        . . . .
. # # # .                        . . # .                        A # # #
. # X # .                        A # # #                        . . . .
. # # # .                        . . # .
. . . . .                        . . . .
```

Wybuch obejmuje każde pole w odległości jego rozmiaru od wskazanego pola. Stożek biegnie od wykonawcy w kierunku tego pola, na każdym kroku szeroki tak samo jak odległy. Linia biegnie tak samo, z szerokością jednego pola. Wszystkie trzy zatrzymują się na stałych przeszkodach, chyba że wybuch wokół użytkownika podaje `throughWalls`. Kształty `box` i `wall` opisuje [Zasięg i kształty obszarów](ruleset-mechanics.md#range-and-area-shapes).

Linia w `mechanics.area` wpisu lub w `area` akcji stworzenia może zawierać `width` w tej samej jednostce co `size`, zaokrąglane do pól z minimum jednego pola (Capability API 1.128), np. `{ "shape": "line", "size": 60, "width": 10 }` dla linii o długości 60 stóp i szerokości 10 stóp; pomiń je dla szerokości jednego pola, a parzysta szerokość w polach umieszcza dodatkową kolumnę po lewej stronie rzucającego.

<a id="line-of-sight-cover-and-height"></a>
### Linia widzenia, osłona i wysokość

**Linia widzenia i osłona.** Engine sprawdza prostą linię pól między atakującym a celem. Ściana lub góra na tej linii blokuje strzał i rozchodzenie się obszaru za nią, a celu nie ma w menu. Woda nie blokuje widoczności: strzał przelatuje nad rzeką, a obszar w kształcie linii biegnie nad nią dalej. Własne walki Engine używają tego samego testu widoczności.

Osłonę odczytuje się z miejsca atakującego, według linii narożnikowych z opcjonalnej reguły siatki z DMG: z najlepszego narożnika atakującego jedna linia do każdego narożnika pola celu. Trzy lub cztery linie przechodzące przez ścianę lub górę to osłona trzech czwartych; dowolna linia przechodząca przez nie albo przez teren stanowiący osłonę (las, ruiny) to połowiczna osłona; sam niski teren nigdy nie daje więcej niż połowę. Cel, którego atakujący w ogóle nie widzi, ma pełną osłonę i nie ma go w menu. Przeciw atakowi cel stojący na terenie stanowiącym osłonę ma co najmniej połowiczną osłonę, chyba że `cover.groundUnderTarget` ma wartość `false` (Capability API 1.770); rzutowi obronnemu pomaga tylko to, co leży między celem a efektem.

- `cover.bonus` to wartość, jaką połowiczna osłona dodaje do obrony, przeciw której wykonuje się atak; dziennik to odnotowuje.
- `cover.threeQuarters` (Capability API 1.74) to wartość dodawana przez osłonę trzech czwartych; bez niego `bonus` służy obu.
- `cover.saves` (1.74) wskazuje rzuty obronne, którym także pomaga osłona. Dotyczy własnego rzutu obronnego akcji, nigdy rzutu kończącego stan ani podtrzymującego koncentrację. Osłonę mierzy się od miejsca wybuchu, a w pozostałych przypadkach od stworzenia, które użyło akcji. Dziennik odnotowuje też tę premię.
- `cover.creatures` (1.74) sprawia, że każdy stojący na drodze, przyjaciel czy wróg, daje połowiczną osłonę.
- Rzut obronny, którego tekst mówi, że cel nic nie zyskuje z osłony (Sacred Flame z 5e), zawiera `"ignoresCover": true` (1.74), w `mechanics.save` wpisu, `save` akcji stworzenia lub `save` użycia przedmiotu.

**Wysokość.** Plansza może mieć wysokość, do trzech poziomów, a w każdej walce z pozycjami wysokość wpływa na ruch i widoczność, niezależnie od zestawu zasad: wejście o poziom wyżej kosztuje jedno pole więcej, zejście nic nie kosztuje, stopień o dwa poziomy lub więcej to klif, po którym nikt nie chodzi (i na który nikt nie zostaje wepchnięty), a teren wyższy niż atakujący i cel blokuje widoczność. Przy strzale w dół z wyższego terenu niska osłona pomiędzy niczego nie ukrywa. Zestaw określa, co dodaje jego system, przez `elevation` (Capability API 1.75; wymaga `distance`):

```json
"elevation": {
  "levelHeight": 5,
  "highGround": "advantage",
  "rangeBonus": 1,
  "falling": { "per": 10, "dice": { "count": 1, "sides": 6 }, "max": 20, "type": "bludgeoning", "prone": "prone" }
}
```

- `levelHeight` to wysokość jednego poziomu we własnej jednostce odległości zestawu.
- `highGround` to to, co daje rzutowi ataku uderzenie z wyższego terenu: `"advantage"` albo `{ "bonus": n }`, odejmowane od obrony, przeciw której wykonuje się atak. Pominięte nic nie daje.
- `rangeBonus` to liczba pól, o którą dalej sięga strzał z wyższego terenu.
- `falling` to skutek upadku: ktoś zepchnięty ze stopnia o dwa poziomy lub więcej ląduje niżej i otrzymuje `dice` za każde `per` wysokości upadku (poziomy razy `levelHeight`), najwyżej `max` kości, typu `type`, a potem stan `prone`, jeśli taki istnieje. Kośćmi rzuca się tak, jak system rzuca obrażenia: sumuje się je albo przy `dice-pool` liczy jako sukcesy pomniejszone o pochłanianie. Upadek jest ciosem jak każdy inny, więc może kogoś powalić lub przerwać jego koncentrację. Dziennik podaje, z jakiej wysokości ktoś spadł. Bez `falling` upadek jest odnotowywany i nic nie robi.

<a id="strikes-at-somebody-walking-away"></a>
### Uderzenia w odchodzącego

**Uderzenia w odchodzących.** Zadeklaruj `opportunity.budget`; gdy walczący wychodzi z zasięgu stojącego wroga, który może działać, ma ten budżet i coś do uderzenia wręcz, ruch ZATRZYMUJE SIĘ w tym miejscu, a Engine pyta wroga, czy chce uderzyć. Uderzenie zużywa budżet i jest rozstrzygane tak samo jak ten atak we własnej turze wroga. Rezygnacja nic nie kosztuje. W obu przypadkach ruch wznawia się z miejsca zatrzymania, płacąc za każde przebyte pole, a uderzenie powalające poruszającego się kończy ruch tam, gdzie upadł. Każdy ma jedną okazję na cały ruch, niezależnie od liczby wyjść trasy z tego samego zasięgu. `disengage` zapobiega temu przez resztę tury; zestaw zasad bez `opportunity` nie ma żadnej z tych mechanik.

Pytanie jest OKNEM i zatrzymuje całą walkę: nic nie rusza, dopóki wszyscy pytani nie odpowiedzą. Za członka drużyny odpowiada gracz, wybierając uderzenie lub sąsiednie Pass; za pozostałych odpowiada ich prowadzący, a za bossa Mistrza Gry – jego własna decyzja. Zob. Okna poniżej.

<a id="what-an-opponent-does-with-a-board"></a>
### Jak przeciwnik korzysta z planszy

**Co przeciwnik robi z planszą.** Przeciwnik prowadzony przez Engine ocenia każde osiągalne pole względem każdej dostępnej z niego opcji, odejmuje wartość za każde uderzenie wywołane ruchem i woli pozostać w miejscu, jeśli już może wykonać najlepszą akcję. Gdy nic nie jest w zasięgu, skraca dystans; najpierw sprintem, jeśli lista `standard` zawiera `dash`. Przy `movementCosts` waży chodzenie kosztujące akcję względem uderzenia, zbliża się, startując bez żadnego ruchu, nie wydaje ostatniej akcji na Disengage, jeśli nie mógłby potem odejść, nie teleportuje się tam, gdzie wystarczyłoby opłacalne chodzenie, i nie sprintuje przez `dash` opłacany z budżetu chodzenia.

**Możliwe odmowy.** `out-of-reach` (poza zasięgiem), `no-line-of-sight` (stała przeszkoda na drodze), `unreachable` (pole, którego ruch nie może opłacić lub na którym nie może się zakończyć) i `bad-cell` (obszar skierowany w niedozwolone miejsce).

<a id="windows-holding-the-fight-open"></a>
## Okna: wstrzymywanie walki

W niektórych chwilach odpowiedzieć może ktoś inny niż działający uczestnik walki. Engine wstrzymuje walkę i pyta tę osobę, zamiast decydować za nią. Taka przerwa nazywa się oknem.

Okno otwierają poniższe zdarzenia, z których pierwsze dwa wynikają z już zadeklarowanych danych:

- **Ktoś odchodzi.** Ruch wychodzący z zasięgu wroga zdolnego do uderzenia zatrzymuje się na tym kroku i pyta wroga. Zob. Uderzenia w odchodzących powyżej.
- **Między turami.** Po zakończeniu tury, zanim zacznie się następna, każdy przeciwnik z `signaturePoints`, którego stać na własną akcję `signature`, jest pytany o jej zakup. Można je kupować tylko wtedy, chyba że `combat.signatureAtTurnStart` stanowi inaczej: akcji specjalnej nie ma w menu niczyjej tury, także własnej.
- **Zaczyna się tura wroga** (Capability API 1.805). Przy `"combat": {"signatureAtTurnStart": true}` każdy posiadacz `signaturePoints` jest też pytany na początku tury przeciwnika, gdy już nastąpi to, co wyzwala ten początek (stany, rzuty obronne, reakcje), a zanim przeciwnik podejmie działanie: boss może dzięki temu działać przed turą bohatera, tak jak przy przewidywaniu w zwykłej walce. Akcje leża mają własny harmonogram i nie są tu oferowane. Jeśli to ustawienie pominięto, akcje specjalne kupuje się tylko między turami, tak jak legendarne akcje w 5e. Zestaw zasad, który go używa, wymaga Capability API 1.805.
- **Ktoś czegoś używa.** Przed rozstrzygnięciem pytana jest każda osoba z DRUGIEJ strony mająca wpis oczekujący takiej chwili, niezależnie od tego, w kogo wycelowano, o ile ten wpis sięga używającego. Akcja standardowa i test przeciwstawny nie otwierają takiej chwili.
- **Coś zostaje w kogoś wycelowane.** Przed rozstrzygnięciem pytana jest każda osoba z DRUGIEJ strony, w którą wycelowano i która ma wpis oczekujący takiej chwili. Leczący sojusznik nie stanowi zagrożenia wymagającego odpowiedzi, więc jego akcja nie otwiera okna.
- **Rzut ataku kogoś trafia.** Przed obrażeniami pytany jest trafiony, jeśli ma wpis oczekujący takiej chwili. To, co wykona, liczy się dla tego ataku: zobacz niżej Chwila po trafieniu.
- **Coś kogoś zraniło.** Po rozstrzygnięciu pytana jest każda zraniona osoba mająca wpis oczekujący TEJ chwili, niezależnie od sprawcy. Otrzymanie obrażeń jest faktem dotyczącym ciebie; wpis kierowany z powrotem na sprawcę nadal nie może być skierowany na sojusznika.
- **Ktoś spada.** Przed obrażeniami i powaleniem, dla każdego, kto ma reakcję sięgającą spadającego i dopuszczającą jego stronę (Capability API 1.124).

- **Ktoś zaczyna swoją turę.** Zanim zadziała, dla wpisu, który sięga go po stronie swoich celów (Capability API 1.131).
- **Pocisk zostaje schwytany.** Po ataku, dla tego, kto zmniejszył jego obrażenia do zera (Capability API 1.416).
- **Atak się zakończył.** Trafiony czy chybiony, dla tego, na kogo był skierowany (Capability API 1.422). Obie te chwile opisują [Reakcje](ruleset-mechanics.md#reactions).

Wpis katalogu lub własna akcja stworzenia może oczekiwać ośmiu ostatnich sytuacji, wskazując odpowiednią chwilę. Gdy jedna akcja otwiera okna `used` i `aimed`, okno `used` otwiera się pierwsze. Jeśli nikt nie anuluje akcji, następnie pytane są cele, a akcja jest rozstrzygana po obu oknach. Okno `hit` otwiera się po każdym trafiającym rzucie, a okno `harmed` po zakończeniu całej akcji. Walkę wstrzymują też przygotowana wcześniej akcja (Capability API 1.288) oraz, przy `symbol-pool`, wybór gracza, na co wyda symbole.

Każde okno działa tak samo:

- **Gdy jest otwarte, nic innego nie rusza.** Działający uczestnik czeka, tura się nie kończy i nie otwiera się inne okno, poza wyjątkami z sekcji [Jeszcze niedostępne](#not-yet). Upadek wstrzymuje lądowanie, dopóki nie zakończy się krok akcji, który go spowodował; o kolejne upadki pyta się potem.
- **Pyta po jednej osobie**, w kolejności tur, każdą raz. Pasowanie zawsze jest odpowiedzią i nic nie kosztuje. Osoba bez dostępnego działania jest pomijana zamiast pytana.
- **Wznawia dokładnie od miejsca zatrzymania.** Ruch jest kontynuowany przez pozostałe pola i zużywa przydział ruchu za każde przebyte pole.
- **Odpowiada ten, kto prowadzi.** Okno własnego członka drużyny należy do ciebie, z opcją i sąsiednim Pass w menu; za przeciwnika odpowiada prowadzący, a o bossa Mistrza Gry pytany jest Mistrz Gry, z możliwością przepuszczenia chwili jako jedną z odpowiedzi.
- **Jest zapisywane razem z walką.** Gra zamknięta w trakcie ruchu wraca z tymi samymi osobami do zapytania i polami do przejścia.

Dla pierwszych dwóch niczego dodatkowo nie deklarujesz: zestaw zasad z `opportunity.budget` otrzymuje jedno, bestiariusz z `signaturePoints` drugie, a zestaw bez obu nigdy ich nie widzi.

<a id="saying-which-moment-an-entry-waits-for"></a>
### Określanie chwili, na którą czeka wpis

**Wskazanie chwili oczekiwanej przez wpis.** Zapisz `mechanics.reaction` jako obiekt zamiast `true`:

```json
"reaction": { "on": "aimed", "at": "source", "cancels": true }
```

- `on` to `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` albo `attacked` i umieszcza wpis w menu tego okna. Tylko te osiem chwil Engine obserwuje. Wpis nadal podający `"reaction": true` mówi jedynie, że nie wykonuje się go w turze; to za mało, by gdziekolwiek go zaoferować, więc nie pojawia się w żadnym menu.
- `at` to `source` (domyślne), `target` albo `chosen`. `source` kieruje wykonywaną akcję na sprawcę chwili i uzupełnia cel, więc nikt go nie wybiera; `chosen` zachowuje własne cele wpisu i pyta o wybór. `target` wskazuje stworzenie, którego dotyczy chwila. Odpowiedź na `falls` trafia w wybranych spadających.
- `cancels` całkowicie zatrzymuje wydarzenie wstrzymane przez okno. Może je podać tylko wpis `used` lub `aimed`: nie można odwołać tego, co już się wydarzyło, a trafienie zostało już rzucone.
- `against` zawęża to, na co wpis odpowiada, do rzeczy użytych z określonych katalogów: `"against": { "catalogs": ["spells"] }` odpowiada na zaklęcie i na nic innego. Akcja bez wpisu za sobą (broń na liście, własna akcja stworzenia) nie pochodzi z żadnego katalogu, więc nigdy nie otwiera tej chwili dla wpisu wskazującego katalogi. Może też wskazywać `entries` lub `actions` (oba poniżej) albo `qualities` (zob. [Reakcje](ruleset-mechanics.md#reactions)). Pomiń `against`, a wpis będzie odpowiadał na wszystko.

Nadaj też `budget`, inaczej zostanie wydany domyślny budżet listy. Reakcja zwykle ma własny budżet, który uniemożliwia uczestnikowi walki użycie kilku reakcji w jednej turze.

**Koszt akcji jest opłacany, zanim ktokolwiek zostanie zapytany.** Anulowanie powstrzymuje akcję, ale nie zwraca jej kosztu: budżet i punkty pul są już zużyte. Zestaw zasad nie może jeszcze zadeklarować zwrotu.

Zapisz kontrę w ten sposób. Na planszy działa tylko przeciw uczestnikowi walki w jej `range`:

```json
"mechanics": {
  "kind": "utility",
  "range": 8,
  "free": true,
  "cost": [{ "pool": "luck", "amount": 1 }],
  "reaction": { "on": "used", "cancels": true, "against": { "catalogs": ["knacks"] } }
}
```

**Kontra sięgająca tylko do pewnego poziomu** (Capability API 1.116). `"upTo": "paid"` w reakcji `used` anulującej akcję zatrzymuje tylko akcje opłacone na poziomie reakcji lub niższym. `"above": { "check": <value>, "dc": 10 }` dodaje test, który może zatrzymać akcję wyższego poziomu, przeciw `dc` plus poziom tej akcji. Na przykład Counterspell z 5e zatrzymuje zaklęcie o poziomie swojej komórki lub niższym, a przy wyższym poziomie wymaga testu atrybutu rzucania zaklęć przeciw 10 + poziom zaklęcia. Można go rzucać na wyższym poziomie jak każde zaklęcie:

```json
"reaction": {
  "on": "used",
  "cancels": true,
  "against": { "catalogs": ["spells"] },
  "upTo": "paid",
  "above": { "check": { "abilityModFromField": "spellcasting_ability" }, "dc": 10 }
}
```

Poziom wszystkiego, co opłacono, to poziom puli, z której pochodzi: własny `level` puli, wartość odczytywana z karty posiadacza, jeśli go podaje (komórki paktu z 5e, rzucane na poziomie komórki czarnoksiężnika), a w przeciwnym razie jej miejsce w grupie, przy czym pierwsza pula ma poziom 1. Zaklęcie ze `spellcasting` stworzenia albo z przedmiotu, którego `use` ustala `level`, liczy się na tym poziomie. Wszystko inne, co nic nie kosztowało albo pochodzi z puli spoza grupy, ma poziom 0, więc każda taka kontra to zatrzymuje. Test używa kości walki i modyfikatorów testów ze stanów reagującego uczestnika; walka `dice-pool` nie ma trudności do osiągnięcia i odrzuca `above`. Stworzenie bez karty zapisuje swój test jako `{ "const": n }`. Gdy reakcja próbuje zatrzymać akcję wyższego poziomu, dziennik pokazuje poziom i rzut, a po sukcesie także zwykły wiersz. Bez `above` akcja wyższego poziomu nie zostaje zatrzymana, a koszt reakcji i tak zostaje poniesiony.

**Chwila po trafieniu.** Wpis z `hit` to sposób zapisania Shield, Parry i Uncanny Dodge. Atak zostaje wstrzymany po rzucie, a trafiony jest pytany, zanim zostaną zadane jakiekolwiek obrażenia. To, co wykona, liczy się dla tego ataku: jego rzut nie jest powtarzany, lecz ponownie sprawdzany względem obecnej obrony trafionego, więc stan dodający do obrony może zamienić trafienie w chybienie, a naturalny wynik, który zawsze trafia, nadal trafia. Stan trwający jeden atak (`endsAfter: "attacked"`) nałożony w odpowiedzi obejmuje ten atak, łącznie z obrażeniami, i zostaje przez niego zużyty; tak wyraża się "zmniejsz obrażenia tego ataku o połowę": `resist-all` na jeden atak.

```json
"mechanics": {
  "kind": "buff",
  "targets": "self",
  "budget": "reaction",
  "reaction": { "on": "hit" },
  "applies": [{ "condition": "shielded", "duration": { "rounds": 1, "at": "turn-start" } }]
}
```

Atak wznawia się dokładnie tam, gdzie go wstrzymano: z pozostałymi celami, a w przypadku akcji stworzenia złożonej z innych akcji – z pozostałymi częściami. Każdy rzut trafiający uczestnika walki z taką reakcją zostaje wstrzymany w ten sam sposób, a walka zapisana przy otwartym oknie wraca w tym samym stanie. Atak wykonany wewnątrz okna (akcja specjalna lub reakcja) nie jest wstrzymywany, ale uderzenie w odchodzącego już tak (Capability API 1.243). Gdy okno się otwiera, dziennik pokazuje rzut i obronę, z którą go porównano. Jeśli reakcja zmieniła obronę, dziennik podaje też, czy atak teraz chybia. Przeciwnicy prowadzeni przez Engine używają reakcji podnoszącej obronę tylko wtedy, gdy zamienia ona trafienie w chybienie.

Pakiet wskazujący chwilę wymaga Capability API 1.33, a używający `used` lub `against` – 1.44. Pakiet czekający na `hit` wymaga 1.46.

<a id="answering-one-spell-or-only-some-blows"></a>
### Odpowiedź na jedno zaklęcie lub tylko niektóre ciosy

**Odpowiedź na jedno zaklęcie wskazane z nazwy** (Capability API 1.117). `against` może wskazywać `entries` w postaci `<catalog>/<entry>` obok `catalogs`, a dopasowanie któregokolwiek uruchamia reakcję. `also` udostępnia tę samą reakcję w maksymalnie trzech dodatkowych chwilach, każdej z własnym `against`. `noDamageFrom` stanu całkowicie chroni posiadacza przed obrażeniami od tych wpisów, dopóki stan działa, niezależnie od rodzaju obrażeń. Shield z 5e wykonuje się, gdy atak trafia i gdy w rzucającego wycelowano Magic Missile, a pod jego działaniem Magic Missile nic nie robi:

```json
"reaction": {
  "on": "hit",
  "also": [{ "on": "aimed", "against": { "entries": ["spells/magic-missile"] } }]
}
```

```json
{
  "condition": "shielded",
  "modifiers": [{ "to": "defense", "flat": 5 }],
  "noDamageFrom": ["spells/magic-missile"]
}
```

Anulować może tylko pierwsza chwila, więc reakcja anulująca nie ma `also`. Katalog wskazany przez wpis musi istnieć w zestawie. Nazwa, której nie ma w tym katalogu, nigdy nie uruchamia reakcji. Dziennik pokazuje obrażenia, którym zapobiegnięto w ten sposób, jako niewrażliwość.

**Odpowiedź tylko na niektóre ciosy** (Capability API 1.118). Chwila `hit` może zawierać `"blow": "melee"` lub `"blow": "ranged"`. Cios jest ciosem wręcz, dopóki cel stoi w zasięgu wręcz broni, więc sztylet rzucony z daleka to cios dystansowy, a ten sam sztylet użyty obok celu to cios wręcz. Broń z zasięgiem wręcz i bez zasięgu dystansowego jest zawsze bronią do walki wręcz, a broń z zasięgiem dystansowym i bez zasięgu wręcz zawsze dystansową. W walce bez planszy broń z zasięgiem wręcz liczy się jako broń do walki wręcz. `"seesSource": true`, w dowolnej chwili poza `falls`, udostępnia reakcję tylko wtedy, gdy posiadacz widzi sprawcę. Wymaga to linii widzenia między nimi na planszy (bez planszy wszyscy widzą wszystkich). Uczestnik walki, który wykonał akcję standardową Hide, jest niewidoczny do początku swojej następnej tury, a przy `combat.hiding` tak długo, jak podaje [Ukrywanie się i szukanie](ruleset-mechanics.md#hiding-and-searching). Parry z 5e używa obu:

```json
"reaction": { "on": "hit", "blow": "melee", "seesSource": true }
```

Oba klucze można też zapisać w chwili w `also`, a `blow` tylko w chwili `hit`, `aimed` lub `attacked`.

<a id="falls-allies-targets-and-turn-starts"></a>
### Upadki, sojusznicy, cele i początki tur

**Łapanie spadających** (Capability API 1.124). Reakcja na `falls`, także w `also`, odpowiada na stworzenie spadające z krawędzi lub latającego zmuszonego do zejścia na ziemię, zanim upadek zada obrażenia lub go przewróci. Jej zasięg i strona celu są sprawdzane względem spadającego, a jej efekt działa na to stworzenie. Dla Feather Fall nadaj wpisowi taką mechanikę i zadeklaruj `feather_falling` w stanach bieżących karty:

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 60,
  "budget": "reaction",
  "cost": [{ "pool": "slots_1", "amount": 1 }],
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

Jego wpis `combat.conditions` to `{ "condition": "feather_falling", "fallsSafely": true }`. Dopóki ten stan trwa, zapobiega obrażeniom od upadku i stanowi prone, który nałożyłby upadek; nie usuwa stanu, który upadek spowodował. Użyj `targets: "self"` dla odpowiedzi tylko na upadek samego rzucającego. Upadek nie ma wpisu źródłowego, więc reakcja na niego nie może zawierać `cancels`, `blow`, `seesSource` ani `against`. Wpis jednocelowy pyta o każdy upadek osobno. Stan wpływa tylko na lądowanie. Engine nie śledzi spowolnionego opadania.

**Odpowiedź za inne stworzenie** (Capability API 1.131). `for` ma domyślnie wartość `self`; `ally` wyklucza posiadacza, a `any` go obejmuje. Oba pytają posiadaczy po stronie celu w wymaganej odległości `within`, w jednostce odległości katalogu, i tylko przy `aimed` lub `hit`. Te klucze działają też w każdej chwili w `also`. `seesSource` nadal wymaga widzenia atakującego. Protection nakłada `own-attacks-disadvantage` na źródło przed rzutem kośćmi ataku. Jego czas trwania `this-action` kończy się, gdy akcja się rozstrzygnie lub zostanie anulowana. Bez wyraźnie określonego zasięgu wobec źródła reakcja postronnego uczestnika walki może dosięgnąć tego źródła; `within` mierzy odległość do chronionego stworzenia. Zadeklaruj `protected_attack` na karcie i nadaj jego stanowi bojowemu ten efekt:

```json
{
  "kind": "debuff",
  "targets": "enemy",
  "budget": "reaction",
  "reaction": { "on": "aimed", "for": "ally", "within": 5, "at": "source", "seesSource": true },
  "applies": [{ "condition": "protected_attack", "duration": "this-action" }]
}
```

**Kierowanie odpowiedzi na cel.** `at: "target"` kieruje reakcję na atakowane stworzenie, a `source` pozostaje atakującym. W tym przykładzie Shield Guardian osoba nosząca amulet jest sojusznikiem w odległości do 5; `parrying` daje `+2` do obrony. Po reakcji wstrzymane trafienie jest ponownie sprawdzane względem nowej obrony tego sojusznika:

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 5,
  "budget": "reaction",
  "reaction": { "on": "hit", "for": "ally", "within": 5, "at": "target" },
  "applies": [{ "condition": "parrying", "duration": "this-action" }]
}
```

**Na początku tury.** `on: "turn-start"` pyta, gdy stworzenie po stronie celów wpisu zaczyna turę w jego zasięgu, zanim to stworzenie zadziała. To stworzenie jest `source`. Szkodliwy wpis odpowiada drugiej stronie, a pomocny własnej. Nie może zawierać `cancels`, `blow`, `against` ani `upTo`. Akcja stworzenia Unnerving Mask wymaga rzutu obronnego Wisdom; czas trwania jednej rundy, liczony według tur objętego stworzenia, obejmuje tę turę i wygasa na jej końcu (pomiń `of: "source"`):

```json
{
  "id": "unnerving_mask",
  "name": "Unnerving Mask",
  "range": 30,
  "budget": "reaction",
  "reaction": { "on": "turn-start", "at": "source", "seesSource": true },
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "negates" },
  "applies": [{ "condition": "frightened", "duration": { "rounds": 1 } }]
}
```

**Anulowanie przy rzucie obronnym.** `cancelSave: { save, dc }` wymaga `cancels`; posiadacz rzuca ze swoimi zwykłymi modyfikatorami rzutów obronnych. Sukces anuluje, porażka pozwala rozstrzygnąć się pierwotnej akcji, a w obu przypadkach reakcja zostaje zużyta. `against.actions` wskazuje od jednej do dwunastu akcji z bloku statystyk, dopasowując całą nazwę bez względu na wielkość liter (każda do 80 znaków). Rock Catching modeluje łapanie skały przez anulowanie całego ataku, łącznie ze wszystkimi jego obrażeniami, a nie tylko obrażeń obuchowych. Identyfikatory rzutów obronnych pochodzą z twojego zestawu (tutaj `dex`; w dołączonym przykładzie 5e `dex_save`):

```json
{
  "on": "aimed",
  "cancels": true,
  "cancelSave": { "save": "dex", "dc": 10 },
  "against": { "actions": ["Rock"] }
}
```

**Łapanie kilku spadających.** Wpis `falls` z `targetCount` większym niż jeden może objąć wszystkie kwalifikujące się stworzenia spadające wskutek jednego ciosu lub efektu, które są w zasięgu i po stronie jego celów. Menu i reżyser walki domyślnie wybierają wszystkie kwalifikujące się do tej liczby, zaczynając od najbliższych; gracz może zmienić wybór. Późniejszy upadek to osobne zdarzenie. Feather Fall używa tego samego stanu `fallsSafely` co wyżej:

```json
{
  "kind": "buff",
  "targets": "ally",
  "targetCount": 5,
  "range": 60,
  "budget": "reaction",
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

<a id="not-yet"></a>
## Jeszcze niedostępne

Engine nie obsługuje poniższych funkcji, więc twój zestaw zasad nie powinien twierdzić inaczej. Jeśli twoje zasady potrzebują którejś z tych funkcji lub czegokolwiek innego, czego Engine jeszcze nie potrafi, [otwórz zgłoszenie](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) w repozytorium Marinara Engine i opisz, czego potrzebują twoje zasady.

- **Plansza ma ograniczenia.** Latający nie może przejść przez lite pole, na żadnej wysokości, chyba że pozwala mu na to `passesObjects` stanu. Stworzenie porusza się tylko przez własne chodzenie, chodzenie wierzchowca, teleportację, pchnięcie (przez test przeciwstawny, wpis, akcję stworzenia, strefę lub zdarzenie na planszy) albo przeciągnięcie lub przeniesienie.
- **Rzut testu przeciwstawnego nie otwiera okna.** Nie można zareagować na ten rzut, ale na spowodowany przez test upadek lub obrażenia już tak.
- **Wpis może oczekiwać tylko ośmiu chwil**, `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` i `attacked` (zob. Okna powyżej). Wpis może oczekiwać tylko tych chwil. Pozostałe okna, takie jak odejście i przerwa między turami, otwiera sama walka. Nie ma chwili rzutu obronnego ani śmierci.
- **Okna rzadko tworzą łańcuch.** Walka ma tylko jedno otwarte okno naraz, więc większość rzeczy zrobionych wewnątrz okna nie otwiera kolejnego: obrażenia od reakcji nie otwierają kolejnego okna, a atak wykonany jako reakcja lub akcja specjalna nie jest wstrzymywany, gdy trafia. Wyjątki to wpis katalogu użyty jako reakcja, na który druga strona może odpowiedzieć (kontrę można więc skontrować), uderzenie w odchodzącego, wstrzymywane, gdy trafia, oraz legendarne rzucenie, akcja leża lub przygotowana wcześniej akcja, które otwierają okna tak jak w turze. Upadek spowodowany w trakcie okna, na który można zareagować, czeka do zamknięcia okna. Dopiero potem pojawia się pytanie o reakcję.
- **Trafieniem jest tylko rzut ataku.** Coś, co zadaje obrażenia bez rzutu ataku (pociski trafiające automatycznie, obszar, przeciw któremu wszyscy wykonują rzut obronny), nie otwiera chwili `hit`.
- **Modyfikatory obrażeń dotyczą tylko trafień atakiem.** Reakcja może nałożyć modyfikator obrażeń na posiadacza albo zmniejszyć o połowę przychodzące obrażenia przez `resist-all`; modyfikatory obrażeń nigdy nie zmieniają efektu opartego wyłącznie na rzucie obronnym, chyba że ustawiają `alsoUnrolled`.
- **Nie ma zwrotów.** Koszt anulowanej akcji pozostaje wydany.
- **`modifiers` stanu mogą zmieniać tylko te wartości:** obronę, rzuty ataku, ataki przeciw posiadaczowi, rzuty obronne, trudność rzutów obronnych, których wymaga posiadacz, testy, testy, by znaleźć posiadacza, szybkość, maksimum zdrowia, zadawane obrażenia i otrzymywane obrażenia. Ta sama lista dotyczy poziomów i efektów przedmiotów. Modyfikatory obrażeń zmieniają tylko trafienia atakiem; dodają się do obrażeń opartych na rzutach obronnych lub do automatycznych trafień tylko wtedy, gdy ustawiają `alsoUnrolled`. Pozostałe klucze stanu (zob. [Mechanika wpisów zestawu zasad](ruleset-mechanics.md)) zmieniają więcej, na przykład wartości cech i rozmiar.
- **Stworzenie zapisane zwykłymi liczbami nie ma toru ran.** W zestawie zasad ze zdrowiem jako torem takie stworzenie nadal traci punkty; nadaj mu `sheet`, by ciosy zaznaczały pola po wcześniejszym uwzględnieniu jego `resist`, `vulnerable` i `immune`.
- **Efekt dodatkowy działa automatycznie.** `on` ma jedną wartość, `hit`, więc otrzymuje go pierwsze kwalifikujące się trafienie w danym okresie. Nie pojawia się pytanie, czy go użyć.
- **Inicjatywa zmieniana atakami ma ograniczenia.** Cios wydający rzuca tylko liczbą inicjatywy, więc żadna broń jej nie zmienia, także przez swoje `floor`. Tylko pochłanianie celu zmniejsza cios zabierający i tylko jego twardość zatrzymuje cios wydający. Załamanie kończy się po stałej liczbie tur, niezależnie od tego, jak daleko poniżej progu spadła liczba. Atak wykonany w oknie (uderzenie w odchodzącego, reakcja lub akcja specjalna) używa pierwszego stylu.
- **Wymyślony przeciwnik niczego nie pochłania i nie ma twardości.** Stworzenie wymyślone przez Mistrza Gry na jedną walkę w samych liczbach jest dopasowywane do twojej skali zagrożenia, która nic nie mówi o pochłanianiu ani twardości, więc nie ma żadnego z nich. Stworzenie zapisane jako `sheet` odczytuje oba ze swojej karty.
