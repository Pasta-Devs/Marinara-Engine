# Game mode: walki z zestawem zasad

Niektóre zestawy zasad, na przykład 5e (SRD 5.1), rozstrzygają całą bitwę według własnych zasad, zamiast udostępniać systemowi walki aplikacji Marinara Engine kilka liczb. Ten przewodnik pokazuje, jak wygląda taka walka i jak rozegrać swoją turę. Jeśli grasz według własnych zasad aplikacji Marinara Engine, zobacz [Game mode: walka](combat.md). Wybór zestawu zasad opisuje przewodnik [Gra z zestawem zasad](rulesets.md).

Tych walk nie rozpoczynasz. Game Master (GM, mistrz gry) rozpoczyna walkę, gdy wymaga tego fabuła, jak w każdej grze. Marinara buduje ją na podstawie arkuszy postaci z drużyny i stworzeń z zestawu zasad albo z przeciwników, których GM opisuje w terminach zestawu zasad.

> **Uwaga:** Gdy **Combat preference** (preferowany rodzaj walki) to **Narrated** (walka opowiadana), walka według zestawu zasad się nie zaczyna. Mistrz gry opisuje wtedy przebieg walki w fabule, a Marinara wykonuje rzuty ataków na podstawie arkuszy postaci. Zobacz [Walki Narrated](combat.md#narrated-battles).

## Ekran walki

Ekran należy do zestawu zasad:

- **Menu** wymienia ataki i zdolności twojej postaci. Przy każdej widać, co zużywa z ekonomii akcji zestawu (tego, co możesz zrobić w każdej turze) i z jego pul (zasobów takich jak komórki zaklęć).
- **Panel poniżej** (na polu bitwy obok planszy, a na telefonie w zakładkach **Akcje** i **Kolejność tur**) pokazuje kolejność tur, rundę, stany wszystkich uczestników pod nazwami z zestawu i to, co zostało z każdego budżetu.
- **Dziennik** wypisuje rzeczywiste obliczenia, na przykład "Juno attacks Rust jackal with Road axe: 8 (5 + 3) + 3 = 11 against Guard 6, a hit."

Marinara zapisuje każde działanie w arkuszu postaci od razu, gdy zostanie wykonane. Niczego nie tracisz po zamknięciu karty przeglądarki w trakcie walki, a po walce GM otrzymuje informację, że wartości są ostateczne.

Aby sprawdzić działanie akcji bez jej wykonywania, najedź na nią kursorem lub przejdź do niej klawiszem <kbd>Tab</kbd>. Na telefonie stuknij **Inspect action** (szczegóły akcji) obok jej nazwy. Zobaczysz opis i możliwe efekty podane w zestawie zasad. Aby zamknąć szczegóły, naciśnij <kbd>Esc</kbd> lub stuknij poza okienkiem.

## Rozgrywanie tury

1. Odczytaj z dziennika i panelu rundę, kolejność i swoje budżety.
2. Wybierz atak albo zdolność z menu.
3. Jeśli wymaga celu, wybierz go z listy. Na polu bitwy możesz też kliknąć cel na planszy.
4. Przeczytaj wiersz dziennika, żeby zobaczyć, co się stało.
5. Gdy nie zostało nic do zrobienia albo chcesz pominąć turę, wybierz **Zakończ turę**.

Jeśli nie możesz działać, akcji może celowo brakować w menu. Sprawdź te możliwości:

- Akcja kosztuje więcej, niż ci zostało. Sprawdź budżety (to, co zostało z każdej puli i akcji) w panelu.
- Akcja przekracza limit zasobu na turę. Pojawi się znowu w twojej następnej turze.
- To sposób na wyrwanie się, który widać tylko wtedy, gdy coś cię trzyma.
- Akcja wymaga celu, a nikt nie jest w zasięgu. Menu pokazuje wtedy **Nobody is in reach. Move closer.** (nikt nie jest w zasięgu; podejdź bliżej). Zobacz [Na polu bitwy](#on-a-battlefield).

Menu grupuje opcje pod takimi nagłówkami, jeśli zestaw zasad je ma:

| Grupa | Co zawiera |
| --- | --- |
| **Attacks**, **Abilities**, **Items** | Twoje ataki, zdolności i przedmioty. |
| **Standard actions** | Typowe akcje zestawu zasad. |
| **Stat block actions** | Akcje wymienione w bloku statystyk stworzenia. |
| **Contests** | Chwyty, pchnięcia i wyrywanie się (zobacz [Testy przeciwstawne](#contests)). |
| **Movement** | Chodzenie po polu bitwy (zobacz [Na polu bitwy](#on-a-battlefield)). |
| **Spend symbols** | To, co dają pozostałe symbole, w zestawie zasad z kośćmi symboli. |
| **Reload**, **Switches** | Przeładowanie i przełączniki zdefiniowane przez zestaw zasad. |
| **End of turn** | Zakończenie tury. |

## Co może obejmować tura

Zestaw zasad określa, co możesz zrobić w jednej turze.

- Jeden atak może zadawać kilka rodzajów obrażeń. Dla każdego rodzaju osobno wykonuje się rzut na obrażenia, uwzględnia odporność i wykonuje rzut obronny, ale całość nadal liczy się jako jeden atak.
- Wydanie jednej akcji może dać kilka uderzeń. Dopóki masz uderzenia do wykorzystania, menu oferuje je bez dodatkowego kosztu i pokazuje, ile zostało. Między uderzeniami możesz użyć czegoś innego albo się przemieścić.
- Zdolność może nic nie kosztować, dać drugą akcję tylko na tę turę albo pozwolić na sprint, wycofanie się lub ukrycie mniejszą częścią tury.
- Coś, co twoja postać robi zawsze, na przykład dodatkowe obrażenia przy pierwszym skutecznym ciosie w turze, dodaje się samo i odnotowuje to w dzienniku.

## Stany

Stan to trwały efekt nałożony na uczestnika walki. Zależnie od zestawu zasad może utrudniać lub ułatwiać twoje rzuty obronne (rzuty na oparcie się efektowi), zmniejszać o połowę wszystkie rodzaje obrażeń, nie pozwalać ci atakować tego, kto go nałożył, ani się do niego zbliżać. Niektóre stany kończą się, gdy ten uczestnik walki zostanie powalony. Może też zmieniać liczbę: dodawać do obrony, dodawać albo odejmować kości w atakach, rzutach obronnych i testach przeciwstawnych albo cię spowalniać. Dziennik pokazuje każdy taki stan obok rzutu, który zmienił, a szanse w menu go uwzględniają. Niektóre stany trwają do początku twojej następnej tury albo tylko do najbliższego ataku lub rzutu obronnego, którego dotyczą. Zestaw zasad może też liczyć coś takiego jak wyczerpanie na torze w twoim arkuszu. Każdy poziom dodaje kolejną karę na czas swojego trwania.

## Gdy postać upada

Niektóre zestawy zasad liczą umieranie jako jedną liczbę, która rośnie i maleje, zamiast liczyć osobno sukcesy i porażki. Karta stanu pokazuje etykietę licznika i rząd kropek, po jednej na każdy krok do śmierci, wypełnionych do bieżącej wartości postaci. W kolejności tur wiersz postaci też pokazuje tę wartość, a kropki pojawiają się po otwarciu wiersza. Czytnik ekranu mówi "Dying 2 of 4", a dziennik używa tego samego brzmienia. Nazwy należą do zestawu zasad, tak samo jak etykiety postaci, która została wcześniej zraniona (zranienie), i postaci, nad którą ciąży wyrok (zagłada). Każda z tych wartości wyświetla się tylko wtedy, gdy jest większa od 0.

- **Upadek.** Przy 0 punktów życia postać zaczyna umierać od liczby, którą ustala zestaw zasad, na przykład 1, albo od wyższej, na przykład 2 po trafieniu krytycznym. Do tej liczby dodaje się wartość zranienia, więc postać, która umierała już wcześniej, następnym razem zaczyna bliżej śmierci. Większość zestawów zasad sprawia też, że postać jest nieprzytomna, i przesuwa jej turę tuż przed turę, w której upadła. Przy tej regule sama siła ciosu nigdy nie zabija: postać umiera, gdy licznik osiągnie swój próg.
- **Test odzyskiwania sił.** Na początku tury umierającej postaci Marinara rzuca zwykły test przeciw liczbie, która rośnie wraz z licznikiem. Nie rzucasz go ty i nie możesz go pominąć. Sukces obniża licznik, a krytyczny sukces obniża go o 2. Porażka go podnosi, a krytyczna porażka podnosi go o 2. Wynik jest krytyczny, gdy leży 10 lub więcej ponad tą liczbą albo pod nią. Ponadto wyrzucenie najwyższej wartości na kości poprawia wynik o jeden stopień, a najniższej pogarsza go o jeden stopień. Dziennik pokazuje rzut, liczbę, którą trzeba było osiągnąć, i zmianę: "Mira's recovery check: 15 against 12, success. Dying 2 to 1."
- **Obrażenia w czasie powalenia.** Każdy cios podnosi licznik o tyle, ile mówi zestaw zasad, a trafienie krytyczne może podnieść go bardziej.
- **Dojście do 0.** Jeśli licznik spadnie do 0, postać przestaje umierać, a zranienie rośnie o 1, ale postać zostaje powalona przy 0 punktach życia i nie wykonuje już testów. Sojusznik nadal może ją uleczyć, a kolejne trafienie sprawia, że znów zaczyna umierać.
- **Leczenie.** Leczenie powyżej 0 punktów życia budzi postać, która działa w następnej turze. Jeśli jeszcze umierała, umieranie się kończy, a zranienie rośnie o 1, chyba że zestaw zasad mówi, że takie leczenie go nie podnosi. Postać, która była już ustabilizowana, zachowuje zranienie, które dostała, gdy licznik doszedł do 0.
- **Śmierć.** Gdy licznik osiągnie próg zestawu zasad, postać nie żyje. Zagłada ten próg obniża.
- **Oszukanie śmierci.** Zestaw zasad może pozwolić, by postać uratowały punkty, na przykład punkty bohatera. Marinara automatycznie wydaje wtedy wszystkie punkty w chwili, gdy postać miałaby umrzeć, bez wcześniejszego pytania o zgodę. Postać przestaje umierać i leży ustabilizowana na 0 punktów życia, a zranienie nie rośnie. Dziennik mówi, co wydano. Gdy punktów nie ma, postać umiera. Punkty nie pomagają, gdy zagłada obniża próg do bieżącej wartości licznika postaci, ani przy efekcie zabijającym od razu.
- **Pierwsza pomoc.** Zestaw zasad może oferować akcję pierwszej pomocy komuś, kto stoi przy umierającej postaci. Im bliżej śmierci jest ta postać, tym wyższą liczbę trzeba osiągnąć. Sukces stabilizuje umierającą postać, a krytyczna porażka może przybliżyć ją o krok do śmierci.
- **Nikt nie stoi.** Walka jest przegrana, gdy nikt w twojej drużynie nie stoi, nawet jeśli ktoś nadal umiera. Trwa dalej tylko wtedy, gdy umierająca postać regeneruje zdrowie i może to ją postawić na nogi.

Zdrowie, obrażenia i liczniki są zapisywane w arkuszu w miarę zmian, tak jak przy reszcie walki. To, co twój zestaw zasad zostawia po stronie GM, na przykład kończenie zranienia leczeniem lub odpoczynkiem, nadal rozstrzyga GM.

## Zestawy z pulą kości

Niektóre zestawy zasad rozstrzygają testy przez rzut pulą kości i zliczenie tych, które osiągnęły wymagany wynik. W walkach używają pul kości w ten sam sposób.

- **Ataki.** Atak rzuca twoją pulą i do trafienia potrzebuje określonej liczby sukcesów, co najmniej jednego. Każdy sukces ponad tę liczbę dodaje kość do obrażeń. Obrażenia też rzuca się kośćmi.
- **Pochłanianie.** Cel może pochłonąć część obrażeń zależnie od ich rodzaju. Pochłanianie to obrona, która działa na jeden z dwóch sposobów: wykonuje rzut kośćmi, z których każda odejmuje jeden punkt obrażeń, albo usuwa kości obrażeń przed rzutem. Pozostałe obrażenia zapisuje się jako rany.
- **Kary i stany.** Twoja kara za rany odejmuje kości z twoich pul tak samo jak z testów, a stan dodaje albo odejmuje kości. Rzuty obronne i testy przeciwstawne też są pulami.
- **Dziennik** podaje, iloma kośćmi rzucono, jaki próg miały osiągnąć, ile sukcesów dały i ile odjęło pochłanianie.
- **Inicjatywa i limity.** Taki zestaw może rzucać na inicjatywę od nowa w każdej rundzie i ograniczać, ile zasobu możesz wydać w jednej turze.

Niektóre zestawy zasad z pulą kości przechowują jedną wartość inicjatywy na całą walkę, a ataki ją zmieniają. Przy każdym ataku wybierasz, jak go wykonać: zabrać dla siebie część liczby celu zamiast zadawać mu obrażenia albo wydać własną liczbę jako kości obrażeń. Atak z wydaniem, który trafi, resetuje twoją liczbę. Chybiony kosztuje cię tyle, ile określa zestaw. Uczestnik walki, którego inicjatywa spadnie do progu załamania (dolnej granicy ustalonej przez zestaw zasad), ulega załamaniu i nie może wydawać inicjatywy, dopóki nie dojdzie do siebie. Kolejność w każdej rundzie wynika z tych liczb, a liczba każdej postaci jest widoczna obok jej zdrowia.

Zestaw zasad, który rzuca kośćmi narracyjnymi z symbolami, na przykład system w stylu Genesys, używa ich także w walce. Przy ataku twoje kości rzuca się przeciw kościom trudności celu, symbole anulują się tak jak przy teście, a pozostałe symbole decydują o trafieniu. Zestaw zasad określa, co dają pozostałe symbole, więc nigdy nie pyta się o to GM.

<a id="contests"></a>

## Testy przeciwstawne

Zestaw zasad może pozwolić każdemu uczestnikowi walki rozpocząć test przeciwstawny: rzut przeciw przeciwnikowi. Możesz chwycić kogoś, przewrócić go albo odepchnąć lub wyrwać się z chwytu. W większości testów przeciwstawnych obie strony rzucają i dodają własną wartość, a wygrywa wyższa suma. W innych rzucasz tylko ty, przeciw stałej liczbie albo liczbie wziętej z rzutu obronnego lub umiejętności przeciwnika. Menu przed wyborem pokazuje twoją szansę na wygraną.

- Wygrany chwyt unieruchamia przeciwnika, dopóki się nie wyrwie albo ty nie padniesz. Przegrany zwykle nic nie zmienia.
- W zestawie zasad z krytycznymi sukcesami i porażkami test przeciwstawny może zrobić więcej przy krytycznym sukcesie. Krytyczna porażka może też cię kosztować, na przykład przewracając cię.
- Wyrwanie się jest w menu tylko wtedy, gdy coś cię trzyma, i tylko wobec tego, kto cię trzyma.
- Odepchnięcie przesuwa cel tylko na polu bitwy. Cel zatrzymuje się na ścianach i na każdym, kto stoi na drodze.

## Odpowiadanie na cudzy ruch

Niektóre zdolności to reakcje: używasz ich w odpowiedzi na ruch innego uczestnika walki, zamiast we własnej turze. Walka zatrzymuje się, a menu oferuje twoją odpowiedź obok **Nie reaguj**, gdy:

- przeciwnik zamierza czegoś użyć,
- coś jest wymierzone w ciebie,
- atak właśnie cię trafił albo
- coś właśnie zadało ci obrażenia,

a ty masz odpowiedź na ten moment. Po trafieniu dziennik podaje wynik rzutu ataku i wartość, przeciwko której go wykonano, więc widać, czy odpowiedź taka jak Shield zamieniłaby go w chybienie. Jeśli jej użyjesz, Marinara sprawdza ten sam rzut ponownie, a dziennik podaje, czy atak nadal trafia.

Przeciwnicy też mogą odpowiadać, na przykład własną paradą. Kontra może powstrzymać zdolność przeciwnika, zanim zadziała, niezależnie od tego, w kogo była wymierzona, o ile przeciwnik jest w zasięgu kontry. Zestaw zasad może określić, że kontra działa tylko przeciwko niektórym rodzajom zdolności, na przykład zaklęcia. Koszt powstrzymanej zdolności i tak zostaje wydany, a na kontrę nikt nie może zareagować.

<a id="on-a-battlefield"></a>

## Na polu bitwy

Zestaw zasad może określać odległość odpowiadającą jednemu polu planszy, w stopach, krokach albo własnej jednostce. Jeżeli tak jest, a **Combat preference** (preferowany rodzaj walki) twojej gry to **Tactical**, walka odbywa się na polu bitwy: z tymi samymi wygenerowanymi planszami, terenem i rozstawieniem co własna [walka taktyczna](combat.md#tactical-battles-and-terrain) aplikacji Marinara Engine. Zestaw zasad bez odległości albo gra ustawiona na **Turn-based** prowadzi walkę bez pozycji, a każdy może wskazać jako cel każdego.

Na polu bitwy o wszystkim decydują liczby zestawu zasad:

- Zasięg ruchu w turze wynika z reguły ruchu zestawu albo z szybkości stworzenia.
- Zasięg broni w walce wręcz i na odległość wynika z jej własnych wierszy.
- Obszar zdolności staje się rzeczywistą eksplozją, stożkiem albo linią, a ściana zatrzymuje strzał.
- Stanie za czymś daje to, co według zestawu zasad daje osłona.
- Wyjście z czyjegoś zasięgu pozwala tej osobie cię zaatakować, jeśli zestaw zasad przypisuje takiemu uderzeniu koszt.
- Ruch odbywa się w ośmiu kierunkach po jednym polu, tak jak na planszach stołowych. To nie jest model czterech kierunków z własnej walki taktycznej aplikacji Marinara Engine.

Korzystanie z planszy:

1. Każde pole to osobny przycisk. Używaj wskaźnika albo klawiszy strzałek. Każde pole opisuje teren, to, kto na nim stoi, i koszt dojścia.
2. Wybierz **Move** (ruch). Pola, do których możesz dojść, podświetlają się z kosztem w jednostce zestawu. Droga pojawia się, gdy najedziesz na pole albo ustawisz na nim fokus. Bursztynowe pole oznacza, że ktoś zaatakuje cię w drodze do niego. Imiona tych osób pojawiają się pod planszą.
3. Wybierz coś, co wymaga celu. Dozwolone cele podświetlają się i możesz je kliknąć na planszy albo na liście.
4. Zdolnością obszarową wyceluj w pole. Pola, w które możesz celować, są podświetlone, a pole pod wskaźnikiem pokazuje, kogo trafiłaby ta zdolność, w tym sojuszników.
5. Naciśnij <kbd>Esc</kbd>, żeby anulować niedokończony wybór i przywrócić fokus klawiatury do menu.

Ruch możesz wydawać przed akcją i po niej. Menu wraca z tym, co zostało, a panel pokazuje resztę jako **Movement** w jednostce zestawu.

Niektóre zestawy zasad wymagają wydania akcji na ruch. Twoja tura zaczyna się wtedy bez ruchu, a każde pole podaje swój koszt, na przykład "1 action". Jedno **Move** może kupić całą twoją szybkość kilka razy, a dziennik mówi, ile akcji wydało. Kupiona i niewykorzystana odległość przepada, gdy zrobisz coś innego, co kosztuje jedną z tych akcji, więc wykorzystaj kupioną odległość przed uderzeniem albo idź na końcu.

Zestaw zasad może korzystać z większej części pola bitwy: stopniowanej osłony aż do osłony w trzech czwartych, wyższego terenu, który zmienia ataki i upadki, stworzeń, które latają, pływają, wspinają się albo ryją w ziemi, akcji **Hide** (ukrycie) i **Search** (szukanie) w menu oraz pauzy, w której przeciwnik decyduje, czy uderzyć, gdy ktoś się od niego odrywa. To, z których z tych możliwości korzysta walka, zależy od zestawu. Zestaw zasad może też pozwalać stworzeniu przeciskać się przez mniejszą przestrzeń, dosiadać wierzchowca albo ciągnąć postać, którą trzyma. Latające stworzenie pokonuje wodę i różnice wysokości dowolnej wielkości, ale nie ścianę.

## Powiązane przewodniki

- [Game mode: gra z zestawem zasad](rulesets.md)
- [Game mode: walka](combat.md)
- [Game mode: rzuty kośćmi i testy umiejętności](dice-and-skill-checks.md)
- [Pisanie zestawów zasad Game mode](../extending/writing-rulesets.md)
