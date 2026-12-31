# Game mode: walka

Walka w trybie Game mode występuje w czterech odmianach: **Turn-based** (walka z menu), **Tactical** (walka na siatce), **Choose Your Action** (walka, w której każda tura to jeden ważny wybór) i **Narrated** (walka opowiadana), którą Game Master opowiada w fabule, bez ekranu bitwy. W każdej odmianie poza Narrated Game Master (GM, czyli AI prowadzące grę) przygotowuje walkę i opisuje wynik, ale Marinara rozstrzyga każdą akcję stałą matematyką rzutów kośćmi, więc AI nigdy nie decyduje, kto trafia.

<a id="which-combat-is-this"></a>

## O którą walkę chodzi?

Marinara ma trzy rodzaje walki, każdy z własnym przewodnikiem:

| Gdzie walczysz | Co rozstrzyga wynik | Przewodnik |
| --- | --- | --- |
| Czat Roleplay z agentem **Combat** | Ekran bitwy agenta | [Starcia bojowe (Roleplay)](../roleplay/combat-encounters.md) |
| Gra w trybie Game mode na własnych zasadach aplikacji Marinara Engine (MRPG lub Legacy) | Matematyka rzutów kośćmi aplikacji Marinara Engine | Ta strona |
| Gra w trybie Game mode na zestawie zasad, który rozstrzyga własne walki, na przykład 5e (SRD 5.1) | Reguły zestawu zasad | [Walki z zestawem zasad](fighting-on-a-ruleset.md) |

Zestaw zasad, który używa swojego arkusza postaci we własnych bitwach aplikacji Marinara Engine, zachowuje walkę opisaną na tej stronie. Zobacz [Co dzieje się w bitwach](rulesets.md#what-happens-in-battles).

## Wybór systemu walki

Między Turn-based, Tactical, Choose Your Action i Narrated wybierasz w polu **Combat preference** (preferowany rodzaj walki) w kroku **World** (świat) kreatora konfiguracji. Aby zmienić wybór później, otwórz **Chat settings** (ustawienia czatu), rozwiń sekcję **Combat style** (styl walki) i wybierz **Battle system** (system walki). Zestaw zasad, który prowadzi własne walki, może ograniczyć dostępne opcje. Opcja Choose Your Action jest dostępna w grze na klasach MRPG bez zestawu zasad oraz w grze, której zestaw zasad zawiera reguły dla tego rodzaju walki. W walce Narrated piszesz, co robi twoja postać, a GM opowiada przebieg walki. Zobacz [Walki Wybierz akcję](#choose-your-action-battles) i [Walki Narrated](#narrated-battles).

## Początek starcia

Walki nie zaczynasz samodzielnie. Robi to GM, kiedy wymaga tego fabuła – na przykład po sprowokowaniu wroga albo po wejściu w zasadzkę. W grze Turn-based lub Tactical nad narracją otwiera się wtedy pełny ekran bitwy, zbudowany na podstawie tego, co dzieje się w fabule: twojej drużyny, przeciwników, ich statystyk i ewentualnych zasad specjalnych.

Ekran pokazuje drużynę po jednej stronie, a przeciwników po drugiej. Każdy walczący ma pasek zdrowia (HP, punkty życia), a jeśli korzysta z umiejętności – także pasek many (MP, punkty magii). Ekran pokazuje też, kto działa jako następny, oraz numer rundy (**Round**).

Sposób rozstrzygania walki zależy od systemu postaci w grze. Każda nowa gra korzysta z klas **MRPG**: każdy walczący używa statystyk, umiejętności i wyposażenia swojej klasy (zobacz [Walki w grze MRPG](#battles-in-an-mrpg-game)). Gra **Legacy**, utworzona przed wprowadzeniem klas MRPG, korzysta ze starszych zasad Attack i Defense opisanych w części [Informacje szczegółowe: gry Legacy](#reference-legacy-games). Opisane niżej ekrany i przyciski są takie same w obu przypadkach.

<a id="interrupt-the-gm"></a>

Żeby przerwać GM, gdy pisze, zobacz [Przerywanie GM](getting-started.md#interrupt-the-gm).

## Rozgrywanie walki Turn-based

Walka Turn-based nie ma planszy. Biorą w niej udział wszyscy członkowie drużyny. Akcję wybierasz dla jednej postaci: pierwszego żyjącego członka drużyny. Pozostali towarzysze działają samodzielnie, chyba że przy konfiguracji gry wyłączysz **Companions fight on their own** (towarzysze walczą samodzielnie) albo ustawisz im **Player** (gracz) w sekcji **Party control and combat styles** (kontrola drużyny i style walki).

W swojej turze wybierz jedną akcję:

| Akcja | Co robi |
| --- | --- |
| **Attack** | Uderza jednego przeciwnika zwykłym atakiem. |
| **Skills** | Używa zdolności specjalnej. Umiejętności mogą kosztować MP. Jedne leczą sojusznika, inne ranią wroga, a jeszcze inne nakładają wzmocnienie albo osłabienie. |
| **Special** | Tylko w grach utworzonych przed wersją 2.5.0. Wpisz dowolną akcję własnymi słowami, a potem naciśnij **Ask GM** (zapytaj GM), na przykład "Kopię piasek w pękniętą soczewkę Strażnika Ruin." O wyniku decyduje GM. |
| **Defend** | Podnosi Defense do końca rundy, więc otrzymujesz mniejsze obrażenia. |
| **Items** | Używa przedmiotu z torby. |
| **Flee** | Natychmiast opuszcza walkę. Zawsze się udaje i od razu kończy walkę. |

Po wyborze rozgrywa się runda. Wyniki widać jako unoszące się liczby obrażeń, zmieniające się paski zdrowia i wpisy w **Combat log** (dziennik walki). Po wygranej pojawia się baner **Victory!**, a gdy drużyna padnie – baner **Defeat...**.

W grze z zestawem zasad **Items** obsługuje własne przedmioty zestawu tak, jak mówi zestaw: ile leczą albo ranią i jakie stany nakładają. Przedmiotu z ładunkami możesz używać, dopóki zostały mu użycia. Jeśli przedmiot wymaga testu, Marinara najpierw rzuca ten test, a po porażce przedmiot zostaje zużyty bez efektu. Przedmioty, którym zestaw nie daje żadnego zastosowania, nie są oferowane. Pozostałe przedmioty działają tak, jak ocenił GM na początku walki, chyba że zestaw zasad wyłącza własne przedmioty trybu Game mode.

<a id="battle-narration"></a>

## Narracja walki

W walce Turn-based **Dziennik walki** opisuje każdy atak krótkim zdaniem, na przykład: "Rogi Xerneas rozbłyskują srebrnym blaskiem, po czym fala energii uderza Houndoom w bok". Obrażenia, leczenie oraz trafienie lub pudło zawsze wyznacza gra i pokazuje je pogrubione po opisie. Model opisuje tylko wygląd ataku.

Najpierw pojawia się prosty wpis, który po chwili zastępuje opis. Marinara prosi o całą rundę w jednym żądaniu, a nie o każdy atak osobno. Wpisy pochodzą z pierwszego dostępnego źródła:

1. Wbudowanego modelu, który działa bezpłatnie na twoim komputerze. Zobacz [Konfiguracja wbudowanego modelu](../connections/local-model.md).
2. Modelu gry wybranego w polu **Połączenie efektów scen**.
3. Tekstów tworzonych bezpłatnie przez Marinara.

Model prowadzący GM nigdy nie służy do narracji walki.

Aby zmienić, ile ataków jest opisywanych, otwórz **Ustawienia czatu**, rozwiń **Styl walki** i wybierz opcję **Narracja walki**:

| Opcja | Działanie |
| --- | --- |
| **Każdy cios** | Opisuje prozą każdy atak. To ustawienie domyślne. |
| **Kluczowe momenty: trafienia krytyczne, nokauty, reakcje** | Pyta model tylko o trafienia krytyczne, nokauty, reakcje żywiołów i superefektywne trafienia. Pozostałe ataki mają teksty aplikacji Marinara Engine. |
| **Wyłączona: prosty dziennik walki** | Pokazuje prosty dziennik walki. |

Walki Tactical na własnych zasadach aplikacji Marinara Engine nie korzystają z narracji walki. Walki na zestawie zasad korzystają z niej, z polem bitwy lub bez niego.

## Rozgrywanie walki Tactical

Walka Tactical umieszcza drużynę i wrogów na polu bitwy podzielonym na siatkę. Każdy kwadrat to pole, na przykład **Plains** (równiny) albo **Forest** (las).

1. Gdy nadejdzie twoja tura (**Player phase**, czyli faza gracza, albo przy imieniu jednostki widać "'s turn"), kliknij swoją jednostkę na siatce. Na planszy pojawi się jej zasięg ruchu. W kolejności tur, w której drużyna działa pierwsza, najpierw wybierz pod planszą, kto działa, na przykład **Begin Mira’s turn** (rozpocznij turę: Mira).
2. Kliknij pole docelowe, a potem **Confirm move** (potwierdzenie ruchu). Kliknij **Reset move** (cofnięcie ruchu), żeby wybrać ponownie.
3. Po ruchu plansza wyświetla "Already moved — choose an action." Wybierz **Attack**, **Skills**, **Item**, **Defend** albo **Wait** (czekanie). **Attack** pojawia się tylko wtedy, gdy cel jest w zasięgu. **Flee** znajduje się na górze, obok **End turn**, i prosi o potwierdzenie.
4. Przy **Attack** plansza wyświetla **Select a target** (wybierz cel). Kliknij wroga. Prognoza ataku pokazuje spodziewany wynik. Kliknij w niej **Attack** (atak), żeby zatwierdzić. **← Back** (wstecz) cofa o jeden krok.
5. Gdy skończysz, kliknij **End turn** (koniec tury). W kolejności tur, w której drużyna działa pierwsza, rozgrywa się potem **Enemy phase** (faza wroga).

Jeśli plansza pokazuje **Resolving…** (rozstrzyganie), poczekaj chwilę. W grach utworzonych przed wersją 2.5.0 przycisk **Restart** po potwierdzeniu zaczyna bitwę od początku na tym samym polu bitwy.

To, kto i kiedy działa, zależy od ustawienia **Turn order** (kolejność tur). Zobacz [Kolejność tur](#turn-order). Plansze i zasady terenu opisuje część [Walka taktyczna i teren](#tactical-battles-and-terrain).

<a id="choose-your-action-battles"></a>
## Walki Choose Your Action

Walka Choose Your Action ma ekran bitwy, ale nie ma planszy. W turze postaci wybierasz jedną akcję i jej cel, a przed decyzją widzisz szanse powodzenia. Gra rzuca kośćmi i mówi, co się dzieje. Ten rodzaj walki pasuje do historii, w których starcie to kilka ważnych decyzji, a rozmowa jest równie dobrym wyjściem jak zwycięstwo.

- **W nowej grze** wybierz **Choose Your Action** w polu **Preferencja walki** w kroku **Świat** kreatora.
- **W grze, w którą już grasz**, otwórz **Ustawienia czatu**, rozwiń sekcję **Styl walki** i ustaw **System walki** na **Choose Your Action: pick each action, and the rules roll the dice** (wybierasz każdą akcję, a zasady rozstrzygają rzuty kośćmi). Zmiana obowiązuje od następnej bitwy.

W grze bez zestawu zasad twoja drużyna walczy z tymi samymi klasami, umiejętnościami, statystykami i wyposażeniem co w każdej innej [walce MRPG](#battles-in-an-mrpg-game). Te elementy są inne:

- **Unik i osłona.** Każdy może przyjąć postawę wraz z atakiem. Unik utrudnia trafienie cię i kosztuje staminę. Osłona pozwala trafić każdemu atakowi, ale zmniejsza zadane obrażenia. Szybkość i Szczęście poprawiają unik, a Obrona i Odporność poprawiają osłonę.
- **Okazje.** Miejsce może oferować coś do wykorzystania, na przykład lampę do przewrócenia albo schronienie. Wróg może mieć słaby punkt, który ujawnia **Read the foe** (rozpoznanie wroga). Gdy poznasz słaby punkt danego rodzaju wroga, przy następnym spotkaniu widzisz go od początku.
- **Rozmowa.** Możesz spróbować porozmawiać w dowolnej turze. Większość wrogów ustępuje dopiero poniżej połowy zdrowia, ale niektórzy słuchają wcześniej. Wróg, któremu zapłacisz za odejście, daje połowę doświadczenia i nie zostawia łupów.
- **Litość.** Gdy zostaną już tylko wrogowie, którzy się poddali, decydujesz, czy ich oszczędzić, czy dobić.
- **Przedmioty.** Na liście są też mikstury, lekarstwa, bomby i inne rzeczy z twoich toreb, które mają zastosowanie w walce. Użycie przedmiotu zużywa akcję i od razu usuwa go z toreb.

Walka zapisuje się po każdym kroku, więc możesz odświeżyć stronę lub wrócić później. Po zwycięstwie doświadczenie i łupy trafiają do arkuszy i toreb drużyny. Niezależnie od zakończenia GM kontynuuje historię na podstawie wyniku. Jak w każdej walce MRPG, wszyscy żyjący członkowie drużyny zaczynają następną walkę z pełnym zdrowiem.

<a id="choose-your-action-with-a-ruleset"></a>
### Choose Your Action z zestawem zasad

W grze z zestawem zasad to on określa dostępne akcje, możliwe odpowiedzi celu i kości używane do rzutów. Drużyna walczy z użyciem wartości, broni i mocy zapisanych w arkuszach postaci. Te elementy zależą od zestawu zasad:

- **Odpowiedzi.** Gdy wróg cię atakuje, możesz wybrać, jak zareagować, na przykład unikiem lub kontratakiem.
- **Płacenie za wynik.** Po rzucie możesz otrzymać możliwość zmiany wyniku, na przykład przez wydanie punktów szczęścia lub przyjęcie kosztu.
- **Obrażenia.** Zranienie może oznaczać utratę zdrowia, zaznaczenie pól, trwałe konsekwencje lub stan. Wróg może też być zagrożeniem, które pokonujesz etapami i które w ogóle nie ma zdrowia.
- **Ustąpienie.** Niektóre zestawy zasad pozwalają drużynie ustąpić w walce na własnych warunkach.

Wszystko, co postać traci, wydaje lub zyskuje, od razu zapisuje się w jej arkuszu. Wyjątkiem jest amunicja: walka liczy ją przy każdym wystrzale, a z toreb znika po zakończeniu walki. To, co się odnawia i kiedy, określają własne zasady odpoczynku i leczenia danego zestawu.

<a id="choose-your-action-in-a-multiplayer-room"></a>
### Choose Your Action w pokoju wieloosobowym

W pokoju wieloosobowym gra ustawiona na Choose Your Action rozgrywa walki jako walki Narrated.

<a id="narrated-battles"></a>

## Walki Narrated

Wybierz **Narrated** (walka opowiadana), aby przejść przez walkę, pisząc, zamiast rozgrywać ją na ekranie bitwy. GM zaczyna i kończy walkę w fabule. Piszesz dalej w tym samym polu tekstowym: powiedz, co robi twoja postać, a GM opisze, co się dzieje, i zdecyduje o wyniku. Jeśli gra ma muzykę, podczas walki słychać muzykę bitewną.

- **W nowej grze** wybierz **Narrated** w polu **Combat preference** w kroku **World** kreatora.
- **W grze, w którą już grasz**, otwórz **Chat settings**, rozwiń sekcję **Combat style** i ustaw **Battle system** na **Narrated: no battle screen, the Game Master narrates fights** (bez ekranu walki, mistrz gry opisuje starcia). Zmiana obowiązuje od następnej bitwy.

Walka Narrated pomija wszystko, co należy do ekranu bitwy:

- **Ekran.** Nie ma pasków zdrowia, menu akcji, planszy ani dziennika walki.
- **Battle narration** (narracja bitwy) i **Turn order** (kolejność tur). Oba ustawienia są ukryte, gdy wybrany jest styl Narrated.
- **Nagrody.** Marinara nie daje łupów ani doświadczenia, więc postacie z klasami MRPG nie zdobywają w tych walkach poziomów. GM nadal może dawać przedmioty w fabule.

Jeśli muzyka bitewna gra dalej po walce, GM jeszcze nie zakończył walki. Napisz, co kończy walkę, na przykład: "Ostatni bandyta ucieka, a my łapiemy oddech".

### Walki opisywane z zestawem zasad

Jeśli gra korzysta z zestawu zasad z regułami walki, GM nadal opowiada jej przebieg, a Marinara wykonuje obliczenia, w których GM łatwo może się pomylić:

- **Pierwsza wiadomość.** Wiadomość rozpoczynająca walkę wymienia wrogów. Marinara dopasowuje każdego do stworzenia z bestiariusza zestawu zasad. Wróg, dla którego w zestawie zasad nie ma stworzenia, walczy ze statystykami odpowiednimi dla poziomu twojej drużyny.
- **Każda runda.** Od drugiej wiadomości Marinara wybiera działania każdego wroga i wykonuje rzuty dla każdego ataku, zaklęcia i rzutu obronnego, zanim GM zacznie pisać. GM opowiada potem historię na podstawie tych wyników.
- **Ataki.** Wiadomość pokazuje kartę rzutu dla każdego ataku lub zaklęcia twojej drużyny, z wynikiem rzutu, liczbą do pokonania i obrażeniami. Gdy wróg rani postać, wiadomość podaje wynik jego rzutu.
- **Zdrowie, zasoby i stany.** Marinara zapisuje rany, wydane zasoby, zużytą amunicję i stany w arkuszach postaci. Śledzi też zdrowie każdego wroga.
- **Umieranie.** Jeśli zestaw zasad przewiduje rzuty przeciw śmierci, Marinara wykonuje je dla postaci, której nie zostały żadne punkty życia, po jednym w każdej odpowiedzi.

GM decyduje, które działania twoich postaci trafiają do opowieści, więc postać może zrobić coś nieoczekiwanego. Jeśli liczba w arkuszu wygląda na błędną, popraw ją w arkuszu. Jeśli chcesz samodzielnie wybierać każdą akcję, wybierz system walki **Turowy** lub **Taktyczny**.

<a id="battles-in-an-mrpg-game"></a>

## Walki w grze MRPG

W grze korzystającej z klas MRPG każdy członek drużyny walczy swoją aktywną klasą: jej statystykami, umiejętnościami i wyposażeniem z arkusza (zobacz [Klasy MRPG](mrpg-classes.md)). Każdy przeciwnik ma kategorię: minion, standard, elite albo boss. Panel obok walki pokazuje, kto działa jako następny, klasę, poziom, szereg i zasoby każdego walczącego, a na końcu także to, co zdobyła drużyna.

<a id="turns-skills-and-resources"></a>

### Tury, umiejętności i zasoby

- **Kolejność tur.** Nie ma rzutów na inicjatywę. Walczący działają na osi czasu, a każda akcja opóźnia następną turę walczącego. Im wyższa jest jego Speed, tym krótsze opóźnienie, więc szybcy walczący działają częściej.
- **Umiejętności.** Sekcja **Skills** pokazuje umiejętności aktywnej klasy oraz przeniesione umiejętności, każdą z kosztem i szacowanym działaniem. Umiejętności magiczne kosztują **MP**, które nie odnawia się podczas walki. Pozostałe kosztują **Stamina**, która odnawia się trochę co turę.
- **Obrona.** Akcja **Defend** podnosi Defense o połowę do następnej tury walczącego i przywraca więcej Stamina.
- **Amunicja i żywioły.** Marksman ładuje rodzaj amunicji, a Channeler skupia żywioł, korzystając z panelu obok walki. Zmiana amunicji lub żywiołu jest darmowa. Jeśli nie dokonasz wyboru, AI dobierze najlepszą opcję dla danego celu.

<a id="hitting-and-damage"></a>

### Trafienia i obrażenia

- **Szansa trafienia** rośnie wraz ze Skill i Luck atakującego, a maleje wraz ze Speed i Luck celu. Nigdy nie spada poniżej 25%.
- **Trafienia krytyczne** wynikają ze Skill atakującego przeciwko Luck celu i zadają podwójne obrażenia.
- **Obrażenia.** Atak bronią zadaje obrażenia równe Strength plus moc ataku, pomniejszone o Defense celu. Zaklęcie albo trafienie kosturem, różdżką lub magicznym katalizatorem korzysta zamiast tego z Magic przeciwko Resistance zamiast Strength przeciwko Defense. Moc rośnie nieco wraz z poziomem, tak jak w przypadku lepszego wyposażenia.
- **Rodzaje obrażeń.** Każde trafienie ma rodzaj: cięte, kłute lub obuchowe dla broni; żywioł (ogień, lód, błyskawica, wiatr, drewno, ziemia, woda albo metal); światło, mrok, trucizna lub surowa magia (obrażenia zadawane przez postać Channeler po zakończeniu kanalizowania). Przeciwnik może być podatny na dany rodzaj (obrażenia większe o 50%), odporny na niego (połowa obrażeń), niewrażliwy albo może go pochłaniać. Gdy trafienie ujawni podatność lub odporność, gra pokazuje ją przy przeciwniku, a drużyna zapamiętuje ją dla każdego przeciwnika tego rodzaju. Podatności na żywioły wynikają z cyklu pięciu faz, w którym każdy żywioł pokonuje następny: drewno rozsadza ziemię, ziemia tamuje wodę, woda gasi ogień, ogień topi metal, a metal ścina drewno.

<a id="rows"></a>

### Szeregi

Walka Turn-based ma po każdej stronie szereg przedni i tylny. Trafienie wręcz zadaje połowę obrażeń, gdy atakujący lub cel stoi w tylnym szeregu, natomiast ataki dystansowe i zaklęcia zadają pełne obrażenia w obu szeregach. Gdy w przednim szeregu jednej strony nikt nie zostaje, jej tylny szereg staje się przednim. Każda klasa ma domyślny szereg, który można zmienić na zakładce **Status** jej arkusza. Walki Tactical nie mają szeregów: to pozycje na planszy decydują, kto może kogo dosięgnąć.

<a id="taunts-yielding-and-taming"></a>

### Prowokowanie, poddawanie się i oswajanie

- **Provoke.** Umiejętność Provoke klasy Sentinel sprawia, że każdy przeciwnik przez 2 tury obiera za cel postać Sentinel. Na planszy przeciwnik, który nie może do niej dotrzeć, podchodzi tak blisko, jak może, i zamiast ataku się przygotowuje.
- **Poddanie się.** Inteligentny przeciwnik, który przegrywa, może się poddać albo uciec. Gdy pozostają tylko przeciwnicy, którzy się poddali, gra pyta o **Spare them** (oszczędź ich) albo **Finish them** (wykończ ich). Przy obu wyborach drużyna dostaje łupy i doświadczenie za tych przeciwników. Przeciwnik niosący skarb, który ucieknie, zabiera skarb ze sobą.
- **Oswajanie.** Tracker może oswoić dziką bestię, której zostało mniej niż 30% HP. Bestia opuszcza walkę i staje się towarzyszem. Zachowujesz towarzysza, nawet jeśli potem przegrasz walkę.

<a id="after-the-fight"></a>

### Po walce

Gdy wygrywasz walkę, wszyscy, którzy w niej uczestniczyli, dostają doświadczenie (zobacz [Poziomy i doświadczenie](mrpg-classes.md#levels-and-experience)). Ekran zwycięstwa wymienia łupy i doświadczenie zdobyte w walce, a panel końcowy pokazuje każdy zdobyty poziom w osobnym wierszu wraz z informacją o tym, o ile wzrosły maksymalne HP i MP, jakie inne statystyki wzrosły oraz jaki awans klasy jest teraz dostępny. Jeśli przegrasz lub uciekniesz, nie dostajesz doświadczenia. Gdy opcja **Permadeath** jest włączona, członek drużyny, który leży pokonany po zakończeniu walki, ginie na stałe.

W grze MRPG ustawienie **Difficulty** decyduje o liczbie i sile przeciwników, zamiast mnożyć zadawane przez nich obrażenia. Na poziomie **Brutal** przeciwnicy mogą mieć o kilka poziomów więcej od drużyny.

## Mechaniki bossów i łupy

Silni przeciwnicy mogą mieć mechaniki bossa, czyli zasady specjalne, które GM pisze na potrzeby danej walki. Mechanika uruchamia się według harmonogramu, na przykład co kilka rund, albo gdy zdrowie bossa spadnie poniżej ustalonego progu. Mechanika może uderzyć w całą drużynę, wzmocnić bossa albo nałożyć efekt statusu. Kiedy się uruchomi, **Combat log** to pokazuje, więc możesz zareagować.

W grze MRPG każdy boss zmienia się też raz w trakcie walki. Gdy jego HP spadnie poniżej połowy, usuwa swoje efekty statusu i zmienia sposób walki. Szybki boss staje się jeszcze szybszy, ale ma mniejszą obronę, a opancerzony zrzuca pancerz, by zyskać szybkość. Boss używający ataków dystansowych lub zaklęć przez jedną turę przygotowuje atak na całą drużynę, więc możesz się bronić albo wcześniej pokonać bossa. Boss uzdrowiciel wznosi tarczę.

Po wygranej przeciwnicy zostawiają łupy, które trafiają prosto do toreb drużyny. Przedmioty mają rzadkość: od common przez uncommon, rare i epic po legendary. Wyższa trudność przesuwa łupy w stronę rzadszych przedmiotów i daje ich nieco więcej. Powiadomienie podaje, co wypadło, a GM dowiaduje się, że łup jest już w twoich torbach.

To, jakie przedmioty wypadają, zależy od twojej gry. W grze, której zestaw zasad ma własne tabele łupów, przeciwnicy zostawiają zamiast tego przedmioty zestawu zasad, a zestaw zasad, który wyłącza własne przedmioty trybu Game mode, daje tylko przedmioty zestawu zasad.

## Quick-time events

GM może wywołać Quick-time event (QTE) przy szybkich momentach akcji, takich jak unik czy pościg. Nad ekranem pojawia się panel, który pokazuje kurczący się pasek odliczania, komunikat **React quickly!** (reaguj szybko) i po jednym ponumerowanym przycisku na każdą opcję. Kliknij wybraną akcję, zanim skończy się czas, żeby zdobyć premię. Im szybciej zareagujesz, tym większa premia. Jeśli czas się skończy, zamiast premii dostajesz karę. QTE nie korzysta z kości.

Aby wyłączyć QTE, na przykład do gry z czytnikiem ekranu albo bez limitów czasu, wyłącz **Quick time events** w kroku **Features** (funkcje) kreatora.

## Walka na telefonie

Na telefonie przyciski akcji trzymają się dołu ekranu. Panele, które się nie mieszczą, przenoszą się do wysuwanej od dołu szuflady, która ma najwyżej cztery zakładki: **Party** (członkowie drużyny i ich zdrowie), **Mech** (zasady specjalne walki, jeśli je ma), **Cues** (kwestie wypowiadane przez walczących w bitwie, jeśli jakieś są) i **Log** (zapis runda po rundzie). Dotknij zakładki, żeby otworzyć jej szufladę. Aby ją zamknąć, dotknij miejsca poza szufladą albo jej przycisku zamykania.

<a id="reference-legacy-games"></a>

## Informacje szczegółowe: gry Legacy

Zasady w tej części dotyczą gier **Legacy** oraz gier, których zestaw zasad używa swojego arkusza postaci we własnych bitwach aplikacji Marinara Engine. Gra korzystająca z klas **MRPG**, czyli każda nowa gra, walczy zamiast tego według zasad opisanych w części [Walki w grze MRPG](#battles-in-an-mrpg-game).

<a id="how-combat-math-works"></a>

### Jak liczona jest walka

O każdej rundzie decyduje stała matematyka rzutów kośćmi, a nie AI. Dzięki temu walka jest uczciwa i spójna. d20 to kość dwudziestościenna (wynik od 1 do 20). W przypadku walk Tactical zobacz też części [Kolejność tur](#turn-order) i [Widzenie, osłona i wysokość](#sight-cover-and-height).

**Inicjatywa.** Na początku każdej rundy każdy walczący rzuca d20 i dolicza premię ze statystyki Speed (Speed podzielona przez 5, zaokrąglona w dół). Kto ma wyższy wynik, działa wcześniej. Walczący pomija rundę, jeśli jest zamrożony, ogłuszony lub uwięziony albo gdy jego Speed spadła do 0.

**Atak i obrona.** Kiedy jeden walczący atakuje drugiego:

1. Atakujący rzuca d20 i dolicza premię ze statystyki Attack.
2. Broniący się rzuca d20 i dolicza premię ze statystyki Defense.
3. Jeśli wynik atakującego jest niższy, atak chybia.
4. Trafienie krytyczne pada przy naturalnej dwudziestce albo gdy atakujący przebije obrońcę o 10 lub więcej.

**Obrażenia.** Przy trafieniu obrażenia bazowe wynikają ze statystyki Attack atakującego i rosną wraz z poziomem. Do tego dochodzą dodatkowe kości d6, a walczący na wyższych poziomach rzucają ich więcej. Trafienie krytyczne mnoży sumę przez 1,5. Następnie Defense broniącego się blokuje z tych obrażeń do 40 procent własnej wartości.

<a id="difficulty-scaling"></a>

#### Skalowanie trudności

W grze Legacy obrażenia są następnie skalowane według poziomu **Difficulty** (trudność) ustawionego w kreatorze konfiguracji. Po nim działają modyfikatory pogody i efektów statusu. Mnożnik dotyczy tylko ataków wrogów, więc w trudniejszej grze wrogowie biją mocniej, a obrażenia twojej drużyny pozostają takie same.

| Trudność | Mnożnik obrażeń wrogów |
| --- | --- |
| Casual | 0,6 |
| Normal | 1,0 |
| Hard | 1,3 |
| Brutal | 1,6 |

Te mnożniki należą do własnych zasad aplikacji Marinara. Zestaw zasad ma własne reguły trudności.

### Efekty statusu i reakcje żywiołów

Gra MRPG ma własne rodzaje obrażeń (zobacz [Trafienia i obrażenia](#hitting-and-damage)), a działanie jej umiejętności, na przykład Poisoned, Asleep czy Slowed, opisano przy każdej umiejętności.

Efekt statusu to tymczasowa zmiana Attack, Defense, Speed albo HP walczącego. Wzmocnienia pomagają, a osłabienia szkodzą. Status trwa określoną liczbę rund, a potem mija. Efekty w rodzaju trucizny odbierają HP co rundę, a efekty w rodzaju regeneracji je przywracają. Zamrożenie, ogłuszenie i uwięzienie sprawiają, że walczący pomija turę.

Część ataków i umiejętności niesie żywioł. Pierwszy żywioł, który trafi w cel, zostawia aurę, czyli utrzymujący się ślad. Inny żywioł, który trafi w ten sam cel, wyzwala reakcję żywiołów, która dodaje premiowe obrażenia, a często też efekt statusu. Reakcje to między innymi Melt, Shatter, Overload, Superconduct, Toxic Blaze, Purification, Eclipse i Electrotoxin. Zachodzą automatycznie i nie trzeba ich włączać.

#### Żywioły

Gra Legacy korzysta z sześciu klasycznych żywiołów: ognia, lodu, błyskawicy, trucizny, świętości i cienia.

Deszcz i burze na otwartym terenie osłabiają ogień i wzmacniają błyskawicę. W walce taktycznej żywioł uderza mocniej w żywioł, który pokonuje, i słabiej w taki, który pokonuje jego.

## Informacje: walka taktyczna

<a id="tactical-battles-and-terrain"></a>

### Walka taktyczna i teren

<a id="battlefield-scenes"></a>

Przy tworzeniu gry nie ma ustawień pola bitwy do wypełnienia. Każda walka dostaje własną planszę, wygenerowaną z nowego ziarna i krótkiego opisu sceny przygotowanego przez GM. GM podaje środowisko, formację i krótki opis terenu, który może prosić o obszary terenu i bariery przy środku albo przy krawędzi. Marinara tworzy dokładny układ pól i pozycje początkowe, dopasowane do rodzaju miejsca walki: las ma drzewa, wśród których można się ukryć, loch ma ściany i korytarze, a miasto ulice. Zaakceptowane pole bitwy jest zapisywane, więc odświeżenie przywraca tę planszę.

Marinara sprawdza opis i układ. Zachowuje żądany teren, a jednocześnie dba o to, żeby uczestnicy starcia mogli do siebie dotrzeć.

Jeśli ograniczeń nie da się pogodzić, walka zgłasza problem. Wtedy **Use generated terrain** (użycie wygenerowanego terenu) rozpoczyna walkę bez odrzuconych elementów terenu. Marinara nigdy nie usuwa żądanych elementów terenu bez poinformowania cię.

| Teren | Ruch pieszy | Obrona i uniki |
| --- | --- | --- |
| Równiny | Koszt 1 punktu ruchu | Bez premii |
| Las | Koszt 2 punktów ruchu | +1 obrony, +15 punktów procentowych uniku |
| Ruiny | Koszt 1 punktu ruchu | +1 obrony, +10 punktów procentowych uniku |
| Góra, woda, ściana | Blokuje ruch pieszy | Bez premii |

Jednostki z ustaloną zdolnością lotu albo teleportacji poruszają się inaczej:

- **Ruch pieszy** prowadzi przez dostępne pola gruntu. Wrogie jednostki blokują drogę, a ruchu nie można zakończyć na zajętym polu.
- **Lot** przekracza teren i jednostki za jeden punkt ruchu na pole, również w lesie. Latająca jednostka może zawisnąć nad polem, które inaczej blokuje ruch, ale nie może zakończyć ruchu na innej jednostce.
- **Teleportacja** ignoruje teren i jednostki po drodze. Cel musi mieścić się w zasięgu ruchu, być wolny i dostępny pieszo. Nie można zakończyć jej w ścianie, na górze ani nad wodą bez podłoża.

Oba specjalne rodzaje ruchu korzystają z bieżącej puli ruchu i odległości liczonej w liniach prostych (nie po przekątnej). Zachowują premie terenu docelowego do obrony i uniku oraz ignorują wysokość. Wysokość lotu, sufity oraz koszty i wymogi widoczności właściwe konkretnym zaklęciom nie są modelowane. Przywoływanie nie jest jeszcze częścią własnego systemu walki aplikacji Marinara.

<a id="turn-order"></a>

### Kolejność tur

Bitwa Tactical rozgrywa tury na jeden z dwóch sposobów:

- **One at a time, by initiative** (po kolei, według inicjatywy): każda jednostka dostaje miejsce w wylosowanej kolejności i działać może tylko ta jednostka, której jest tura. Plansza pokazuje kolejność.
- **Your whole party, then the enemies** (najpierw cała drużyna, potem wrogowie): każda jednostka drużyny może działać, a potem rozgrywa się faza wroga. Tak działają gry VN.

Aby to zmienić, otwórz **Chat settings**, rozwiń sekcję **Combat style** i wybierz **Turn order**. To ustawienie pojawia się, gdy **Battle system** to Tactical, chyba że zestaw zasad gry prowadzi własne walki. Zmiana obowiązuje od następnej bitwy. Trwająca bitwa zachowuje swoją kolejność.

<a id="sight-cover-and-height"></a>

### Widzenie, osłona i wysokość

- **Widzenie.** Ściany i góry blokują widzenie. Jednostka może zaatakować, użyć umiejętności albo przedmiotu tylko wobec celu, który widzi.
- **Osłona.** Coś między atakującym a celem chroni cel. Osłonę połowiczną daje pole lasu lub ruin na linii ataku oraz ściana lub góra, która zasłania część widoku. Ściana lub góra, która zasłania większość widoku, daje osłonę w trzech czwartych. Osłona połowiczna odejmuje od szansy trafienia 15 punktów procentowych, a osłona w trzech czwartych odejmuje 30. Premia z pola, na którym stoi cel, i jego osłona się nie sumują: działa tylko większa z nich.
- **Wysokość.** Na planszy z górami góra ma dwa poziomy wysokości, a teren wokół niej jeden poziom. Wejście o jeden poziom wyżej kosztuje jeden dodatkowy punkt ruchu, a zejście nic nie kosztuje. Różnica dwóch poziomów lub więcej to urwisko, którego nikt nie pokona pieszo ani w górę, ani w dół. Wyższy teren blokuje też widzenie między dwoma niższymi polami. Atak z wyższego terenu w dół dodaje 10 do szansy trafienia, atak dystansowy z wyższego terenu sięga o jedno pole dalej, a niska osłona, taka jak las, nie ukrywa celu przed atakiem z góry.

## Powiązane przewodniki

- [Game mode: walki z zestawem zasad](fighting-on-a-ruleset.md)
- [Game mode: rzuty kośćmi i testy umiejętności](dice-and-skill-checks.md)
- [Game mode: drużyna i postacie NPC](party-and-npcs.md)
- [Game mode: pierwsze kroki](getting-started.md)
- [Starcia bojowe (Roleplay)](../roleplay/combat-encounters.md)
