# Garderoba: stroje i przemiany

Garderoba przechowuje warianty wyglądu, które możesz zastosować w czacie do postaci lub persony bez kopiowania całego pola **Wygląd**: codzienne ubrania, strój kąpielowy, formę wilkołaka lub przebranie. Nic się nie zmienia, dopóki nie wybierzesz elementu w czacie. Jedynym wyjątkiem jest [domyślny strój](#set-a-default-outfit).

Są dwa rodzaje elementów:

- **Strój** uzupełnia Wygląd. W czatach, w których jest noszony, AI czyta Wygląd, a po nim `Outfit (name): …`.
- **Przemiana** zastępuje Wygląd, na przykład formą wilkołaka, wzmocnioną postacią lub przebraniem. AI czyta `Form (name): …` zamiast Wyglądu, a domyślny strój również zostaje zdjęty. Strój wybrany w czacie nadal można nosić razem z przemianą.

Możesz używać elementu, który nie ma tekstu. AI czyta zamiast niego opis, a jeśli go nie ma – zaznaczone tagi obrazów, na przykład `Outfit (Pyjamas): striped flannel pyjamas`, lub `Current outfit: name`, gdy nie ma żadnego z nich. Przemiana bez tekstu nie zastępuje Wyglądu: Wygląd karty i domyślny strój pozostają, a za nimi pojawia się wiersz przemiany. Element, który ma tylko nazwę i folder sprite'ów, nadal działa.

## Dodawanie stroju lub przemiany

**Garderoba** znajduje się pod polem **Wygląd**, w sekcji **Wygląd** edytora postaci lub persony. Zobacz [Tworzenie i edycja postaci](creating-and-editing-characters.md).

1. Kliknij **Dodaj strój** lub **Dodaj przemianę**.
2. Opcjonalnie: kliknij tytuł, na przykład **Strój 1**, i wpisz nazwę, taką jak `Pyjamas`. Nazwa może mieć do 60 znaków.
3. Opcjonalnie: wpisz jednoliniowy **Opis**, na przykład `white terry bathrobe`, do 120 znaków. Pojawia się pod menu elementu w sekcji **Ustawienia czatu → Garderoba**, a Character Tracker odczytuje go przy wyborze elementu. Narrator widzi go w krótkim przypomnieniu `<current_wardrobe>`, gdy element jest noszony lub gdy przywoła go [tag ze słowem kluczowym](#bring-up-an-item-with-keyword-tags).
4. Opisz wygląd na zakładce **Proza** lub wpisz kilka słów i pozwól różdżce dokończyć. Zobacz [Dokończenie elementu różdżką](#finish-an-item-with-the-wand). W każdej chwili możesz przełączyć między **Strój** a **Przemiana**; **?** obok przełącznika wyjaśnia obie opcje.
5. Opcjonalnie: otwórz **Tagi obrazów** i dodaj tagi oraz **Negative tags** (tagi negatywne) do promptów obrazów, tak jak w polu Wygląd.
6. Opcjonalnie: wybierz folder sprite'ów w sekcji **Sprite'y**, na przykład folder `Pyjamas`. Menu wymienia foldery mimiki i całych postaci; folder twarzy i folder całych postaci o tej samej nazwie to jeden wybór, a folder zawierający tylko jeden rodzaj ma odpowiednie oznaczenie, na przykład `Beach (full-body only)`. Foldery tworzysz w sekcji **Obrazy**, pod **Sprite'y**. Zobacz [Sprite'y postaci](sprites.md#folders-and-selection).
7. Opcjonalnie: otwórz **Obrazy** i kliknij **Dodaj obraz**, żeby dodać do czterech obrazów wyglądu, każdy z podpisem, lub **Wygeneruj z AI**, żeby narysować nowy. Zobacz [Generowanie obrazu elementu](#generate-a-picture-of-an-item).
8. Opcjonalnie: w polu **Tagi** wpisz etykiety, takie jak `date, sportswear`, i naciśnij <kbd>Enter</kbd> lub kliknij **Dodaj**. Lista pod polem podpowiada tagi z innych elementów karty. Kliknij tag, żeby stał się słowem kluczowym: podświetli się i pokaże klucz. Zobacz [Przywoływanie elementu tagami ze słowami kluczowymi](#bring-up-an-item-with-keyword-tags).
9. Opcjonalnie, tylko dla strojów: kliknij gwiazdkę obok przycisku usuwania, żeby ustawić domyślny strój karty. Domyślny może być tylko jeden strój; jeśli oznaczysz gwiazdką inny strój, to on stanie się domyślny.
10. Kliknij **Zapisz**.

Garderoba mieści do 100 elementów.

Żeby usunąć element, kliknij jego przycisk kosza, potwierdź przez **Usuń**, a następnie kliknij **Zapisz**. Czaty, które wybrały ten element, przestają go używać. Ich drugi wybór z garderoby pozostaje.

<a id="wear-an-item-in-a-chat"></a>

## Noszenie elementu w czacie

1. Otwórz **Ustawienia czatu** i rozwiń **Garderoba**.
2. Znajdź postać lub personę. Każda z elementami garderoby otrzymuje menu **Strój**, a jeśli karta ma przemianę – także menu **Forma**.
3. Wybierz element. Wybierz **Brak**, żeby zdjąć strój, lub **Pierwotna**, żeby zakończyć przemianę.

Gdy karta ma domyślny strój, w menu jest **Domyślny (nazwa)**, który czat nosi do czasu innego wyboru. Menu wymienia też ten sam strój pod jego własną nazwą, co [zakłada go jako pełny strój](#set-a-default-outfit). Gdy wybrana jest przemiana z tekstem, menu pokazuje **Brak** zamiast domyślnego stroju, ponieważ przemiana go zdejmuje. Każde menu czyści tylko własny wybór, więc wyczyść oba, żeby odzyskać pierwotny wygląd karty. Wybór jest zapisywany w czacie, nie w karcie, i obowiązuje od następnej odpowiedzi.

<a id="let-the-character-tracker-change-outfits"></a>

### Pozwól agentowi Character Tracker zmieniać stroje

Character Tracker może zmieniać strój i formę za ciebie. Włącz **Zmieniaj stroje i formy na podstawie fabuły** w jego ustawieniach **Garderoba**. Gdy postać w odpowiedzi przebiera się lub przemienia, tracker wybiera pasujący strój lub formę z jej garderoby, a krótka informacja podaje, co się zmieniło.

- Tracker może też zdjąć strój, na przykład gdy postać ma na sobie coś, czego nie opisuje żaden strój, choćby szlafrok po prysznicu. Postać nosi wtedy to, co tracker zapisze w jej polu **Strój**, a domyślny strój również zostaje zdjęty.
- Jeśli tracker wybierze domyślny strój, znów działa on jako [domyślny](#set-a-default-outfit). Jeśli aktywna jest przemiana z tekstem, strój zostaje zamiast tego założony jako pełny wybór. Gdy przemiana się kończy, postać wraca do pierwotnej formy.
- Character Tracker nigdy nie zmienia persony. W tym celu włącz to samo ustawienie w agencie **Persona Stats**, który będzie zmieniał strój i formę persony w taki sam sposób. Persona będąca też jedną z postaci czatu pozostaje pod kontrolą agenta Character Tracker.
- Jeśli tracker poda nazwę elementu, który nie istnieje, obecny wybór pozostaje.
- Zablokuj pole **Strój** postaci w trackerze, żeby zachować jej strój, lub pole **Wygląd**, żeby zachować formę.

Narrator widzi nowy strój od następnej odpowiedzi. Swipe lub ponownie wygenerowana odpowiedź nie cofa zmiany; wybierz strój ponownie w sekcji **Garderoba**, jeśli chcesz go przywrócić. Zobacz [Spis pobieranych agentów](../agents/built-in-agents.md).

<a id="set-a-default-outfit"></a>

## Ustawianie domyślnego stroju

Domyślny strój to ubranie postaci w czacie, w którym nie wybrano stroju, na przykład jej codzienne ubrania. Żeby go ustawić, kliknij gwiazdkę przy stroju.

Domyślny strój działa jak wybrany strój: AI czyta go po Wyglądzie, a jego tagi obrazów, folder sprite'ów i obrazy referencyjne są używane. Jest jedna różnica. Wybrany strój jest dodatkowo przypominany AI po historii czatu, żeby narrator o nim nie zapomniał. Domyślny strój nie jest przypominany, więc postacie mogą w opowieści swobodnie zmieniać ubrania.

- Wybranie innego stroju w czacie zastępuje go; ponowne wybranie **Domyślny (nazwa)** go przywraca.
- **Brak** zdejmuje strój całkowicie, także domyślny, więc czat odczytuje Wygląd karty w zapisanej postaci.
- Używana przemiana z tekstem też zdejmuje domyślny strój, ponieważ opisuje cały wygląd, z ubraniem lub bez.
- Menu wymienia też domyślny strój pod jego własną nazwą: wybranie go tam nakłada go jako pełny strój, z przypomnieniem, i pozostaje on pod każdą przemianą.

<a id="finish-an-item-with-the-wand"></a>

## Dokończenie elementu różdżką

Różdżka na końcu wiersza **Proza** i **Tagi obrazów** otwartego elementu przepisuje ten element. Nigdy nie tworzy nowego. Utwórz element, wpisz kilka notatek, na przykład nazwę `outfit a for beach` i wiersz tekstu, a następnie kliknij różdżkę.

- Na zakładce **Proza** pisze nazwę, **Opis** i tekst na podstawie dotychczasowej zawartości elementu, używając karty jako odniesienia. Czyta też nazwy i opisy pozostałych elementów, żeby żadnego nie powtórzyć. Dla stroju różdżka opisuje tylko to, co postać nosi na sobie i przy sobie. Dla przemiany opisuje cały zmieniony wygląd. Nazwę, która wygląda na gotową, na przykład `Beach bikini set`, zostawia, a roboczą zastępuje.
- Na zakładce **Tagi obrazów** pisze tagi elementu: tagi ubrań dla stroju, bo własne tagi karty już opisują ciało, i cały wygląd dla przemiany, której tagi zastępują tagi karty. Istniejące tagi, które nie wynikają z tekstu elementu, na przykład wyzwalacz LoRA, pozostają na początku, a **Negative tags** nie są zmieniane.

Używa tego samego połączenia co różdżka karty (zobacz [Pisanie pola karty różdżką](creating-and-editing-characters.md#write-a-card-field-with-the-wand)) i zmienia tylko niezapisaną kopię roboczą. Aby przywrócić wcześniejszą wersję elementu, kliknij **Undo** (cofnięcie) w komunikacie, który pojawia się, gdy różdżka skończy. Jeśli podczas jej działania zmienisz te pola lub przełączysz kartę, spóźniony wynik nie nadpisze twojej pracy.

<a id="generate-a-picture-of-an-item"></a>

## Generowanie obrazu elementu

W sekcji **Obrazy** elementu kliknij **Wygeneruj z AI**. Otwiera się generator awatara ustawiony na rysowanie postaci od stóp do głów, więc widać cały strój. Prompt wypełnia się tak, jak wysłałby go czat używający tylko tego elementu: **Wygląd**, a po nim strój, lub sama przemiana, w postaci tagów obrazów, gdy karta ich używa, wraz z tagami negatywnymi. Awatar i [arkusz postaci](sprites.md#character-sheet) z karty są proponowane jako odniesienie dla podobieństwa. Kliknij **Add to pictures** (dodanie do obrazów), żeby dodać wynik do obrazów elementu, gdzie możesz nadać mu podpis lub zaznaczyć **Avatar while worn** (awatar podczas noszenia).

## Używanie obrazu jako awatara podczas noszenia

1. Otwórz **Obrazy** stroju lub przemiany. Możesz też kliknąć okrągły obraz w wierszu elementu, który otworzy tę sekcję.
2. Pod jednym z obrazów zaznacz **Avatar while worn**.
3. Opcjonalnie: kliknij **Dostosuj kadrowanie**, żeby wykadrować go jak awatar.

W czacie, w którym element jest noszony, ten obraz zastępuje awatar postaci lub persony. Widać go przy wiadomościach (także starszych), w nagłówku czatu i w portretach trackera. Karta zachowuje własny awatar: biblioteka pokazuje zwykły, a każdy inny czat stosuje własne wybory garderoby.

- Używana przemiana ma pierwszeństwo przed strojem. Czat pokazuje oznaczony obraz przemiany albo zwykły awatar, jeśli go nie ma, nawet gdy strój ma oznaczony obraz.
- Sprite'y mimiki nadal mają pierwszeństwo tam, gdzie zastępują awatary (**Awatary ekspresji**, **Use expression sprites for tracker portraits** (używanie sprite'ów mimiki do portretów trackera)). Tak samo portret sceny ustawiony w trackerze.
- Lista czatów i powiadomienia zachowują zwykły awatar.

Każdy obraz ma też opcję **Reference for image generation** (referencja do generowania obrazów), domyślnie włączoną. Odznacz ją dla obrazu, który ma służyć tylko jako awatar: nie trafi wtedy nigdy do generowania obrazów. Te dwie opcje są niezależne, więc czysty portret może być awatarem, a arkusz postaci z kilkoma widokami – odniesieniem. W przypadku przemiany jej pierwszy obraz oznaczony jako referencja zastępuje awatar lub Arkusz postaci przy generowaniu obrazów.

<a id="bring-up-an-item-with-keyword-tags"></a>

## Przywoływanie elementu tagami ze słowami kluczowymi

Tagi ze słowami kluczowymi przywołują stroje i przemiany, które postać ma, ale których nie używa, gdy opowieść sprawia, że stają się istotne. Gdy jedna z dwóch ostatnich wiadomości zawiera słowo kluczowe (jako całe słowo, bez względu na wielkość liter), notatka `<current_wardrobe>` wymienia element z jego opisem, na przykład `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` lub `Forms Miyu can take that fit the scene, to use only if the story calls for one`.

W każdej turze wymienia najwyżej trzy elementy na postać; gdy pasuje ich więcej, na przykład kilka strojów `casual`, Marinara pokazuje je na zmianę. Używane już elementy nigdy nie są wymieniane, a same tagi nigdy nie trafiają do AI.

Tagi, które nie są słowami kluczowymi, tylko oznaczają elementy dla ciebie i agentów. Nie zmieniają kolejności elementów i nigdy nie są wysyłane do AI ani do promptów obrazów. Zwinięty element pokazuje tagi pod nazwą. Element przyjmuje do 20 tagów o długości do 40 znaków; tag różniący się od istniejącego tylko wielkością liter nie jest dodawany. Pakiety agentów mogą wyświetlać elementy z tagami i wybierać je według tagu, na przykład strój z tagiem `date`, oraz zmieniać tagi elementu bez ruszania reszty karty. Asystentka **Professor Mari** też może je odczytywać i zapisywać.

## Importowanie lub eksportowanie garderoby

Kliknij **Import / Export** (import i eksport) w sekcji **Garderoba**, żeby otworzyć **Import / Export wardrobe** (import i eksport garderoby).

- **Export JSON** (eksport JSON) pobiera stroje i przemiany karty jako jeden plik JSON. Zaznacz **Include N pictures** (dołączenie N obrazów) (N to liczba obrazów), żeby umieścić w pliku obrazy referencyjne i awatary, co zwiększa jego rozmiar.
- **Import JSON** (import JSON) wczytuje elementy z eksportu garderoby aplikacji Marinara Engine, garderoby Slurp, pliku JSON karty postaci lub listy strojów. Upuść pliki na pole lub wklej JSON, a następnie kliknij **Preview items** (podgląd elementów). Zaznacz wybrane elementy i kliknij **Import N items** (import N elementów). Włącz **Replace current wardrobe** (zastąpienie bieżącej garderoby), żeby zastąpić elementy zamiast dodawać nowe za nimi.

Elementy przekraczające limit 100 są pomijane. Kliknij **Zapisz**, żeby zachować zaimportowane elementy.

## Jak używana jest garderoba

Ta sekcja opisuje, co każda część aplikacji Marinara Engine robi z noszonym elementem.

### Narrator

W czacie, w którym coś jest noszone, prompt kończy się krótką notatką `<current_wardrobe>` po historii czatu. Podaje ona każdą używaną przemianę i strój w jednym krótkim wierszu, z opisem lub początkiem tekstu (na przykład `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`), dla postaci i persony, oraz wyjaśnia, że forma zmienia wygląd postaci, a strój zastępuje opisane w nim ubranie. Pełny opis pozostaje w polu Wygląd. Dalej są elementy przywołane tagami ze słowami kluczowymi. Czat, w którym nic nie jest noszone i nie pasuje żadne słowo kluczowe, nie otrzymuje notatki.

Żeby umieścić notatkę gdzie indziej w trybie Roleplay, dodaj znacznik **Current wardrobe** (bieżąca garderoba) do [presetu](../prompts/presets.md) i przeciągnij go w wybrane miejsce. Ukryj znacznik, żeby pominąć notatkę. Presety mogą też umieszczać sam strój przez `{{outfit}}` i `{{personaOutfit}}`. Gdy nic nie jest noszone, są puste. Wygląd zawiera już strój, więc większość presetów nie potrzebuje żadnego z nich.

### Prompty obrazów

- Gdy karta używa opcji **Tagi obrazów**, zaznaczone tagi stroju trafiają za nimi. Bez zaznaczonych tagów dodawany jest jego tekst. Jego **Negative tags** są dodawane do tagów karty.
- Zaznaczone tagi i tagi negatywne przemiany zastępują tagi karty. Bez nich prompty obrazów używają tekstu przemiany, nigdy tagów karty. Przemiana bez tekstu i zaznaczonych tagów zachowuje tagi karty.
- Opis sceny, w tym wiersz stroju agenta Character Tracker, nadal ma pierwszeństwo przed garderobą.

### Sprite'y

Gdy noszony jest element z folderem sprite'ów, czat pokazuje sprite'y z tego folderu. Używa też folderu drugiego rodzaju (mimiki lub całych postaci) o tej samej nazwie. Agent **Expression Engine** też spośród nich wybiera.

- Dla stroju brakująca w folderze mimika pochodzi ze sprite'ów poza folderami, a w dalszej kolejności z innego folderu.
- Przemiana pokazuje tylko sprite'y z własnego folderu; dopiero gdy folder nie ma sprite'ów mimiki lub całych postaci, Marinara używa innych twoich sprite'ów tego rodzaju.
- Przy jednoczesnym użyciu przemiany i stroju pierwszeństwo ma folder przemiany. Usunięty folder jest traktowany jak brak folderu.
- Awatar 2D zbudowany ze sprite'ów używa tego samego folderu, a zapisana konfiguracja PNGTuber pokazuje wersję każdej twarzy z folderu, jeśli taka istnieje.

Gdy element nie jest używany, agent Expression Engine nie używa jego folderu dla zwykłej nazwy mimiki: zwykłe `neutral` pokazuje `neutral` spoza folderów, a nie `neutral_white` stroju. Agent nadal widzi te sprite'y i może wybrać je po pełnej nazwie, a mimika dostępna tylko w tym folderze nadal jest używana. Foldery niepowiązane z żadnym elementem działają jak wcześniej.

W sekcji **Obrazy → Sprite'y** powiązany folder pokazuje plakietkę, na przykład **Strój · White Raven**; kliknij ją, żeby otworzyć element w Garderobie. Z powrotem w elemencie przycisk **Pokaż White Raven w sekcji Sprite'y** pod selektorem folderu otwiera folder.

<a id="reference-pictures"></a>

### Obrazy referencyjne

Przy włączonej opcji **Wysyłaj referencje awatarów** agent Illustrator, selfie i klipy (poza klipem zaczynającym się od awatara) wysyłają obrazy referencyjne noszonego stroju po awatarze lub Arkuszu postaci. Dla używanej przemiany wysyłają jej pierwszy obraz referencyjny zamiast awatara lub Arkusza postaci. Obraz z wyłączoną opcją **Reference for image generation** nigdy nie jest wysyłany.

- Dla agenta Illustrator obowiązuje ustawienie **Obrazy referencyjne trafiają do**, więc jego autor promptów też może je widzieć. Zobacz [Illustrator](../media/illustrator-agent.md). Selfie zawsze wysyłają je do modelu obrazów, tak jak awatar.
- Własny obraz każdej postaci jest wysyłany jako pierwszy. Obrazy strojów zajmują pozostałe miejsca na referencje.
- Usługa obrazów, która zaczyna obraz od pierwszej referencji, na przykład Arli AI, otrzymuje tylko pierwszy obraz referencyjny przemiany.
- Klip, którego pierwszą klatką jest awatar, nie wysyła obrazów garderoby: zaczyna od awatara, a gdy go nie ma – od sprite'a.
- Ponowne generowanie obrazu wysyła te same obrazy jeszcze raz, jeśli przyjmuje je połączenie użyte do ponownego generowania. Połączenie zaczynające od pierwszej referencji otrzymuje tylko obrazy przemiany.
- Eksportowane karty zawierają obrazy.
- W NovelAI V5 zaznacz **Tylko strój** pod obrazem stroju, gdy ubrania nosi na nim ktoś inny: NovelAI bierze wtedy ubrania, a nie twarz tej osoby. Zobacz [Dostawcy obrazów](../media/image-providers.md).

Przy wyłączonej opcji **Wysyłaj referencje awatarów** nie są wysyłane żadne obrazy z garderoby. Arkusz postaci z włączoną opcją **Use as reference for illustrations** (użycie jako referencji do ilustracji) nadal trafia do ilustracji i selfie, z wyjątkiem czasu, gdy używana jest przemiana z obrazem referencyjnym, bo arkusz pokazywałby niewłaściwy wygląd.

## Powiązane przewodniki

- [Tworzenie i edycja postaci](creating-and-editing-characters.md)
- [Persony](personas.md)
- [Sprite'y postaci](sprites.md)
- [Ustawienia czatu](../chats/chat-settings.md)
- [Illustrator](../media/illustrator-agent.md)
