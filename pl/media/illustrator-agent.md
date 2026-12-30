# Agent Illustrator

**Illustrator** to agent do pobrania, który w trakcie czatu rysuje obrazy twoich scen. Z tego przewodnika dowiesz się, jak go włączyć, wybrać styl graficzny i model obrazów oraz tworzyć klipy. Agent to niewielki pomocnik AI, który działa automatycznie w obrębie jednego czatu.

## Co robi agent Illustrator

Illustrator to agent przetwarzania końcowego, więc uruchamia się po tym, jak AI skończy każdą odpowiedź. Czyta ostatnią odpowiedź i ocenia, czy dana chwila zasługuje na obraz. Jeśli tak, pisze prompt obrazu (tekst, który mówi modelowi obrazów, co ma narysować) i wysyła go do twojej usługi obrazów. Każdy obraz, który tworzy, zapisuje się w **Gallery** (galeria) czatu.

Nie rysuje do każdej wiadomości. Po utworzeniu obrazu domyślnie czeka na 5 przyjętych wiadomości użytkownika i asystenta, zanim będzie mógł zrobić kolejny. Każdy czat Roleplay może zmienić tę liczbę. Swipe ani ponowne generowanie odpowiedzi nie przesuwają licznika. Jeśli agent uzna, że dana chwila nie zasługuje na obraz, pomija ją.

Działa w czatach w trybie Roleplay i Game mode. Jego instalacja dodaje też selfie i [wiadomości wideo](../conversation/selfies.md#video-messages) w trybie Conversation. Konfiguracja opisana w tym przewodniku dotyczy trybu Roleplay. Tryb Game mode ma własny przełącznik i własne opcje (zobacz [Game mode](#game-mode-the-game-illustrator-toggle)).

## Zanim zaczniesz

Agent Illustrator pisze prompt, ale obraz rysuje osobny model obrazów. Potrzebujesz takiego modelu. Zobacz [Dostawcy generowania obrazów i konfiguracja](image-providers.md).

Model obrazów możesz mu udostępnić na jeden z tych sposobów.

1. Ustaw zadanie **Images** (obrazy) na zakładce **Jobs** (zadania) panelu **Connections** (Połączenia).
2. Albo przypisz agentowi Illustrator własny model obrazów na jego ekranie **Open setup** (pełna konfiguracja).
3. Możesz też wybrać model tylko dla tego czatu na liście **Image model** (model obrazów) na karcie Illustrator w **Chat settings**.

Jeśli nie da się znaleźć żadnego modelu obrazów, obraz nie powstaje, a aplikacja prosi o wybranie modelu.

## Włączanie agenta Illustrator

Zanim zaczniesz: zainstaluj agenta **Illustrator** z katalogu **Agent organizer** (organizowanie agentów). Zobacz [Agenci: pomocnicy AI w czatach](../agents/agents-overview.md).

1. Otwórz czat Roleplay, który chcesz ilustrować.
2. Otwórz **Chat settings** (ustawienia czatu) i znajdź sekcję **Agents** (Agenci).
3. Włącz **Enable agents** (włączenie agentów).
4. W grupie **Misc agents** (pozostali agenci) znajdź **Illustrator** i dodaj go przyciskiem z plusem.

Pojawia się karta **Illustrator** z własnymi opcjami. Agenci zużywają dodatkowe tokeny i mogą dodawać wywołania modelu w każdej turze. Szacunkowe liczby tokenów obejmują tylko instrukcje agentów.

<a id="game-mode-the-game-illustrator-toggle"></a>

### Game mode: przełącznik Game Illustrator

Tryb Game mode nie ma listy **Prompt mode** (tryb promptu). Otwórz **Chat settings** gry, znajdź **Illustrator** w sekcji **Agents** (agenci) i włącz **Game Illustrator**. Podczas gry tworzy on ilustracje scen, portrety postaci i tła miejsc. Poniżej pojawiają się wtedy jego pozostałe opcje, na przykład **Automatic visuals** (automatyczne obrazy) i **Prompt model** (model promptu).

## Wybór stylu graficznego

Lista **Prompt mode** (na karcie z etykietą **Prompt**) ustala styl graficzny każdego promptu, który pisze agent Illustrator. Nowy agent Illustrator startuje ze stylem **Illustration**.

| Styl | Co rysuje |
| --- | --- |
| **Illustration** | Pojedynczy, dopracowany obraz sceny. Styl ogólnego przeznaczenia. |
| **Comic page** | Strona komiksu z kadrami, dymkami dialogowymi, podpisami i efektami dźwiękowymi. |
| **Colored manga** | Kolorowa scena w stylu mangi ze stylizowanymi dymkami i efektami dźwiękowymi. |
| **B&W manga** | Czarno-biała strona mangi z tuszowanymi kreskami i cieniowaniem rastrem. |
| **Background** | Ujęcie miejsca albo kadr ustalający, bez postaci. |
| **Selfie** | Selfie zrobione w roli albo swobodny portret. |

Ostateczny wygląd zależy też od profilu stylu. Zobacz [Profile stylu obrazów](style-profiles.md).

Żeby narysować jeden obraz w innym stylu bez zmiany stylu wybranego dla czatu, wpisz `/illustrate template=` i nazwę stylu, na przykład `/illustrate template="Comic Page"`. Zobacz [Lista komend slash](../chats/slash-commands.md#illustrate-and-make-artifacts).

## Wybór modelu promptu

**Prompt model** to model tekstowy, który pisze prompt obrazu. Nie rysuje. Wybierz go z listy **Prompt model** na karcie. Domyślna wartość to **Agent default** (ustawienie domyślne agenta): własny model agenta Illustrator, jeśli mu jakiś przypisano, w przeciwnym razie twój model Agents, a w przeciwnym razie model czatu. Obrazy scen w Game mode używają modelu scen, potem modelu czatu, potem twojego modelu Agents. Pole podaje model, którego użyje, a selfie, wideo i obrazy z pola wiadomości używają tego samego. Wybierz inny model tekstowy, jeśli prompty ma pisać inny model.

Model obrazów, który rysuje obraz, to ten ustawiony w sekcji **Zanim zaczniesz**.

## Spójny wygląd postaci

Dwa ustawienia na karcie pomagają zachować ten sam wygląd postaci na kolejnych obrazach. Oba są na początku wyłączone.

**Attach card appearance** (dołączenie wyglądu z karty) dopisuje do promptu obrazu zapisany opis wyglądu każdej widocznej postaci. W czacie Roleplay jest to lista z czterema opcjami.

- **Off** (wyłączone)
- **Images only** (tylko obrazy), czyli zwykłe działanie.
- **Videos only** (tylko filmy): klip dostaje opis wyglądu postaci, które pokazuje. Ma to największe znaczenie przy klipie **Prompt only**, który nie ma obrazu.
- **Images and videos** (obrazy i filmy): jedno i drugie.

Gdy to ustawienie jest włączone, karta lub persona korzystająca z zakładki **Tagi obrazów** wysyła te tagi zamiast opisu słownego z pola **Wygląd**. Przydają się one, gdy opis jest napisany dla narratora, ale model obrazów źle go odczytuje. Zostaw pełny opis w zakładce **Proza** pola **Wygląd**, a w zakładce **Tagi obrazów** wpisz krótszą wersję w formie tagów i zaznacz pole **Używaj do promptów obrazów**. Gdy pole jest odznaczone lub tagi są puste, prompty obrazów korzystają z opisu słownego. Narrator zawsze widzi opis słowny. Wariant pola Wygląd aktywny w czacie korzysta z własnych tagów lub opisu słownego.

**Negative tags** karty lub persony trafiają do modelu piszącego prompt tą samą drogą. Model kopiuje je do osobnego promptu negatywnego tej postaci w NovelAI albo do promptu negatywnego obrazu, gdy postać jest na nim sama, chyba że jakiś tag wprost przeczy scenie. Przy kilku postaciach na innym modelu obrazów zostają poza promptem negatywnym, który dotknąłby wszystkich. Marinara nic do tego nie dodaje, więc nigdy nie są wysyłane dwa razy, nawet gdy **Prompt grammar** ma wartość **Wyłączone** (zobacz [Profile stylu obrazów](style-profiles.md#prompt-grammar-modes)).

**Send avatar references** (wysyłanie awatarów jako referencji) wysyła do usługi obrazów awatary postaci i persony albo ich sprite'y jako obrazy referencyjne, żeby model mógł odwzorować twarz lub strój. Nie każda usługa je przyjmuje. W czacie Roleplay jest to lista, tak jak **Attach card appearance**. Gdy uwzględnisz filmy, klip, którego **First frame** (pierwsza klatka) ma wartość **Prompt only**, zaczyna się od awatara lub sprite'a postaci, a ta opcja ma wtedy nazwę **Prompt only (avatar from Send avatar references)**.

Postać lub persona z włączoną opcją **Use as reference for illustrations** (użycie jako referencji do ilustracji), pod jej [arkuszem postaci](../characters/sprites.md#character-sheet), wysyła ten arkusz zamiast awatara. Arkusz trafia do ilustracji nawet wtedy, gdy opcja **Send avatar references** jest wyłączona. Wysyłane są wtedy tylko arkusze, bez awatarów i sprite'ów. Taka karta nie potrzebuje tekstu w polu **Wygląd** gdy jej arkusz jest wysyłany do usługi obrazów, która odwzorowuje postać z obrazu, takiej jak NovelAI V4.5 i V5, GPT Image lub Gemini: model piszący prompty pozostawia wygląd arkuszowi.

Ustawienie **Reference pictures go to** (odbiorca obrazów referencyjnych) określa, kto otrzymuje obrazy referencyjne, w tym arkusze:

- **Automatic** (automatycznie, domyślnie): model obrazów, jeśli jego połączenie przyjmuje obrazy referencyjne albo przekazuje je innemu, które je przyjmuje; w przeciwnym razie model piszący prompty.
- **Image model** (model obrazów): tylko model obrazów. Jeśli połączenie nie przyjmuje obrazów referencyjnych, żadne nie są wysyłane.
- **Prompt writer** (model piszący prompty): tylko model piszący prompty agenta Illustrator, który ogląda obrazy i opisuje to, co widzi, w prompcie obrazu.
- **Both** (oba): model obrazów i model piszący prompty.

Użyj opcji z modelem piszącym prompty dla połączeń obrazów, które nie przyjmują obrazów referencyjnych, takich jak Pollinations lub modele NovelAI starsze niż V4.5. Musi to być model odczytujący obrazy. Jeśli ich odmówi, żądanie jest wysyłane ponownie bez obrazów, a ten model nie dostaje ich aż do ponownego uruchomienia serwera. Model piszący prompty, którego połączenie oznaczono jako nieodczytujące obrazów, nie dostaje żadnych. Wysyłanie mu obrazów zużywa tokeny przy każdym uruchomieniu. Wysyłane są najwyżej cztery obrazy: z kart wymienionych w `[illustrate: characters="…"]`, a w przeciwnym razie z aktywnych postaci i persony czatu, potem obrazy ich używanych elementów [garderoby](../characters/wardrobe.md#reference-pictures), a na końcu obrazy aktywnych wpisów lorebooków. W polu **What to carry over from the pictures** (co przenieść z obrazów) określasz, co model piszący prompty ma kopiować, na przykład sam wygląd postaci, bez stylu graficznego. Czat w trybie Roleplay może mieć własne ustawienie **Reference pictures go to** w sekcji **Send avatar references**.

Możesz też zostawić model obrazów, który nie przyjmuje obrazów referencyjnych, a rysowanie obrazów z referencjami powierzyć drugiemu modelowi. Zobacz [Inny model do obrazów z referencjami](image-providers.md#use-another-model-for-pictures-with-references).

W czacie Roleplay obrazy z pola **Reference images** (obrazy referencyjne) wpisu lorebooka też trafiają do modelu obrazów, gdy wpis jest aktywny dla odpowiedzi. Używaj ich do kostiumu, rekwizytu albo pomieszczenia, do których obraz ma pasować. Nie włącza ich żadne ustawienie. Dostaje je tylko usługa obrazów, która przyjmuje obrazy referencyjne. Usługi Arli AI, SD Web UI i Draw Things nie dostają żadnych, bo zaczęłyby obraz od obrazu z wpisu. Przy włączonej opcji **Send avatar references** podlegają one ustawieniu **Reference pictures go to**, tak jak awatary: **Prompt writer** wysyła je zamiast tego do modelu piszącego prompty, po obrazach postaci. Trafiają po obrazie **Location reference image** (obraz referencyjny lokalizacji) z [World Maps](../agents/hierarchical-maps.md) i po awatarach, a wszystkich obrazów jest najwyżej sześć. Wpis, którego pole **Position** (pozycja) ma wartość **Outlet**, wysyła swoje obrazy tylko wtedy, gdy jego Outlet zostanie użyty, i nigdy z przycisku **Illustrate** (zilustruj) w galerii.

<a id="control-how-often-it-draws"></a>

## Częstotliwość rysowania

Karta agenta Illustrator ma przycisk **Open setup**, który otwiera pełny ekran konfiguracji. Ustawia się tam domyślny odstęp uruchamiania i przypisuje agentowi własny model obrazów.

Każdy czat Roleplay ma własne pole **Image run interval** (odstęp między obrazami) na karcie w **Chat settings** ("Messages between automatic images in this chat. 0 means only when you ask."). Czat bez własnej wartości korzysta z wartości z ekranu konfiguracji, domyślnie **5**. Karta pokazuje **Using agent default** albo **Chat override**. Naciśnij **Use agent default** (użycie wartości domyślnej agenta), żeby wrócić do tej wartości. Gdy dodajesz agenta Illustrator do czatu, okno dodawania pokazuje to samo pole i zapisuje wartość tylko dla tego czatu.

Ustaw **Image run interval** na **0**, żeby przejść w tryb wyłącznie ręczny. Zatrzymuje to automatyczne uruchomienia, w tym automatyczne tła scen, ale agent pozostaje dostępny w działaniach galerii. Ustaw liczbę dodatnią, żeby wznowić automatyczne działanie.

Żeby od razu zrobić obraz, otwórz **Chat settings**, rozwiń sekcję **Gallery** i kliknij **Illustrate**. Agent Illustrator uruchamia się natychmiast, jednorazowo, a przycisk pokazuje **Generating...**.

## Tworzenie klipów

W czacie Roleplay w **Chat settings → Agents → Illustrator** jest ustawienie **Illustrator makes** (co tworzy agent Illustrator).

- **Pictures** (domyślne): tylko obrazy.
- **Pictures and clips** (obrazy i klipy): agent Illustrator może też zamienić nowy obraz w krótki klip, gdy liczy się ruch, na przykład w scenie akcji, pościgu albo gdy coś się rozbija. Dotyczy to także obrazów, o które narrator prosi za pomocą `[illustrate]`. Illustrator pisze opis ruchu, zgodnie z **Video prompting instructions** (instrukcje do promptów wideo) modelu wideo. Obraz pojawia się najpierw, a gdy klip jest gotowy, Marinara dodaje go do tej samej wiadomości.
- **Clips only** (tylko klipy): wszędzie tam, gdzie agent Illustrator pokazałby obraz, pokazuje krótki klip. Narysowany obraz staje się pierwszą klatką klipu i trafia do galerii, a nie do odpowiedzi. Jeśli klip się nie uda, pokazywany jest obraz.

Klipy korzystają z modelu wideo ustawionego w **Scene videos** (wideo sceny), a każdy klip to osobne żądanie wideo. Bez działającego modelu wideo agent Illustrator tworzy obrazy nawet przy **Clips only**. Własni agenci tworzący obrazy stosują to samo ustawienie. Zobacz [Generowanie wideo sceny](scene-video.md).

**Video run interval** (odstęp między klipami) pojawia się, gdy agent Illustrator tworzy klipy. Określa, ile wiadomości użytkownika i asystenta musi minąć od klipu do następnego, i jest niezależne od **Image run interval**.

- Przy **Clips only** każde uruchomienie to klip, **Video run interval** ustala, jak często działa agent Illustrator, a **Image run interval** jest ukryte.
- Czat bez własnej wartości korzysta z **Video run interval** z ekranu **Open setup** albo z wartości 5.
- **0**: Illustrator nie tworzy klipów automatycznie. Dotyczy to także próśb `[illustrate]`, które dostają wtedy obraz.
- Jedna odpowiedź dostaje najwyżej tyle klipów, ile wskazuje **Maks. liczba filmów na odpowiedź** (filmy na odpowiedź) w **Ustawienia → Obrazy i wideo → Generowanie wideo** (ustawienia, obrazy i wideo, generowanie wideo).
- Nadal możesz animować obraz z galerii. Przy **Clips only** przycisk **Illustrate** przy wiadomości tworzy klip.
- Swipe odpowiedzi, która dostała klip, liczy się jako nowa odpowiedź i może dostać własny klip. Wcześniejszy swipe zachowuje swój klip.

**First frame**, w tej samej sekcji, ustala, od czego zaczyna się każdy klip w trybie Roleplay: klipy agenta Illustrator, komenda `/video` i przycisk **Video** (wideo) w galerii. Do wyboru jest nowy obraz agenta Illustrator, awatar lub sprite wymienionej postaci, obraz z awatarem jako zastępstwem albo brak obrazu. Wiadomości wideo w trybie Conversation korzystają z tego samego ustawienia.

- **Clips only** z awatarem lub bez obrazu: żaden obraz nie jest rysowany. Klip powstaje ze sceny i ruchu opisanych przez agenta Illustrator.
- **Pictures and clips**: obraz nadal się pokazuje. Tylko klip zaczyna się od awatara albo bez obrazu.
- Bez wybranej pierwszej klatki klip nigdy nie rysuje obrazu tylko dla siebie. **Pictures and clips** animuje obraz, który agent Illustrator właśnie utworzył. **Clips only**, `/video` i **Video** tworzą klip wyłącznie na podstawie sceny.

Klip bez własnego obrazu opisuje wszystkich, których wymienia, łącznie z twoją personą. Pierwsza klatka z awatarem zaczyna się od osoby wymienionej jako pierwsza.

Ponowne uruchomienie agenta Illustrator przyciskiem **Illustrate** przy wiadomości także stosuje się do **Illustrator makes** i **First frame**.

<a id="backgrounds-and-weather"></a>

## Tła i pogoda

Illustrator maluje też tła. Na karcie agenta Illustrator w **Ustawienia czatu → Agenci**:

- **Generuj tła scen** maluje tło, gdy historia przenosi się w nowe miejsce, chyba że masz już jego obraz.
- **Warianty pogodowe teł** (warianty teł z pogodą) przemalowuje bieżące tło zgodnie z pogodą w historii, z ruchomym deszczem lub śniegiem widocznym tylko w oknach pomieszczenia.
- **Wersje tła według pory dnia** przemalowuje tło na świt, dzień, zachód słońca lub noc, gdy pora dnia w opowieści się zmienia.
- **Kontrole modelu decyzyjnego** sprawdza modelem decyzyjnym każdą odpowiedź pod kątem nowego miejsca, pogody lub pory dnia, aby tła nie czekały na interwał uruchomień.

Wszystkie te opcje są domyślnie wyłączone. Zobacz [Pogodowe wersje teł](../roleplay/backgrounds.md#weather-versions-of-backgrounds).

<a id="check-pictures-with-a-decision-model"></a>

## Sprawdzanie obrazów modelem decyzyjnym

Z wbudowanym [modelem decyzyjnym odczytującym obrazy](../connections/decision-models.md#features-that-look-at-pictures) (Liquid d1, Valen lub Winnow) sekcja Illustrator oferuje trzy dodatkowe ustawienia. Wszystkie są domyślnie wyłączone, a bez takiego modelu są wyszarzone i mają ikonę ⓘ.

- **Sprawdzanie obrazów** ogląda każdy nowy obraz, wersję pogodową i selfie oraz sprawdza, czy przedstawia to, o co proszono. Selfie jest też porównywane z awatarem postaci. **Utwórz kolejny, jeśli nie pasuje** rysuje obraz jeszcze raz, jeśli nie przejdzie on sprawdzenia. **Zawsze twórz dwa i zachowuj lepszy** rysuje dwa obrazy i zachowuje lepszy. Każdy dodatkowy obraz to kolejne generowanie obrazu.
- **Sprawdź też** (w sekcji **Sprawdzanie obrazów**) dodaje własne warunki, po jednym w wierszu, najwyżej 6, na przykład `Kaelen has short red hair`. Zacznij wiersz od `not:`, jeśli opisujesz coś, czego obraz nie powinien przedstawiać, na przykład `not: The picture has writing or a watermark`.
- **Pomiń obraz, jeśli najnowszy już to przedstawia** porównuje najnowszy obraz z czatu z tym, co ma zostać narysowane, i nie rysuje nowego, jeśli powtarzałby najnowszy. Obrazy, o które prosisz, są tworzone zawsze.
- **Użyj ponownie tła z biblioteki, które wygląda jak to miejsce** wspomaga opcję **Generuj tła scen**: gdy żadne tło w bibliotece nie ma nazwy nowego miejsca, model decyzyjny ogląda najwyżej 4 tła z biblioteki, których nazwy mają wspólne słowo z tym miejscem, i pokazuje pasujące tło z biblioteki zamiast rysować nowe. Gdy model w zadaniu **Embeddingi** odczytuje obrazy, tak jak wbudowany Nemotron-3.5-Embed-1B, model decyzyjny najpierw sprawdza 2 tła najbardziej przypominające to miejsce, nawet jeśli ich nazwy nie mają z nim wspólnego słowa (zobacz [Wbudowany model embeddingów](../connections/providers-reference.md#built-in-embedding-model)).

W czacie w trybie Conversation opcja **Sprawdzanie obrazów** znajduje się w sekcji Illustrator i dotyczy selfie.

Sprawdzenie, którego nie da się wykonać, jest uznawane za zaliczone, więc obraz zostaje zachowany.

## Wiele postaci w usłudze NovelAI

Gdy agent Illustrator rysuje w usłudze NovelAI modelem V4, V4.5 lub V5, model piszący prompt dodaje jeden opis postaci dla każdej widocznej postaci, nawet gdy widoczna jest tylko jedna. Każdy opis zawiera wygląd tej postaci, strój, wyraz twarzy i pozę. Przybliżone położenie w kadrze opis dostaje tylko wtedy, gdy scena ma wyraźny układ; w przeciwnym razie NovelAI sam rozmieszcza postacie. Marinara sprawdza opisy względem listy postaci w scenie, odrzuca te, których nie da się dopasować, a pozostałe wysyła do usługi NovelAI jako natywne prompty postaci obok głównego promptu. Dzięki temu włosy, ubrania i inne cechy nie mieszają się między postaciami. Obrazy z przycisku **Illustrate** i z komendy `[illustrate]` postaci dostają te same opisy.

V5 przyjmuje do 22 postaci. V4 i V4.5 przyjmują do 6. Gdy widocznych postaci jest więcej, zachowywane są najważniejsze, a reszta staje się bezimiennym tłem.

Stałe cechy pochodzą z pola **Appearance**. Jeśli zawiera ono już tagi Danbooru, są kopiowane bez zmian. Jeśli zawiera zwykły tekst, model piszący prompt zamienia go na tagi. Ubranie pochodzi z bieżącego stroju zapisanego w trackerze postaci, gdy tracker działa, i również jest zamieniane na tagi.

Po włączeniu **Attach card appearance** model piszący prompt dostaje też pełną treść pola Appearance każdej karty i persony w czacie, więc treść długich kart i kart zbiorowych (opisujących kilka postaci) nie jest ucinana. Karty zbiorowe opisujące kilka postaci w formacie `[NAME] tags | [NAME] tags` są rozpisywane osobno dla każdej postaci. Model kopiuje stałe cechy do pasującego opisu, traktuje tagi ubrań z karty jako ustawienie domyślne, które tracker lub scena zastępuje, i pomija postacie nieobecne w scenie. Gdy opisy wrócą, Marinara dopisuje do głównego promptu wiersz z wyglądem tylko dla widocznej postaci, której model nie dał opisu. Gdy model pomija opisy całkowicie, Marinara dopisuje wiersz tylko dla postaci, które wymienił jako widoczne, i pomija tę, której tagi są już w głównym prompcie.

Nie trzeba niczego ustawiać. Opisy pojawiają się tylko dla usługi NovelAI na jej własnym serwerze, więc proxy ani inna usługa nie są tym objęte. Po włączeniu **Przeglądaj prompty obrazów i wideo** okno podglądu pokazuje opisy pod głównym promptem, tylko do odczytu. Główny prompt edytuje się jak zwykle.

## Zapisywanie w galeriach i podgląd promptu

W **Ustawienia → Obrazy i wideo → Ogólne generowanie** opcja **Save generated images to character galleries** (zapisywanie wygenerowanych obrazów w galeriach postaci) jest domyślnie włączona. Wyłącz ją, żeby ilustracje i selfie z czatu nie trafiały do galerii przedstawionych postaci i person. Obrazy nadal pojawiają się w rozmowie i w galerii czatu, a ręczne zapisywanie w galerii nadal działa. Istniejące wpisy pozostają bez zmian. Galerie współdzielą pliki obrazów, więc ta opcja decyduje o tym, w których galeriach widnieje obraz. Nie usuwa żadnych plików.

Przy nowych ilustracjach z usługi NovelAI inspektor obrazu pokazuje prompt sceny i stylu, a po nim pozytywne opisy postaci, oddzielone przez ` | `. Prompt zapisany w galerii jest taki sam.

Żeby narysować ilustrację jeszcze raz ze zmienionym promptem, bez ponownego generowania odpowiedzi, otwórz ją i użyj przycisku **Regenerate image** (ponowne wygenerowanie obrazu). Zobacz [Ponowne generowanie obrazu](scene-backgrounds.md#regenerating-an-image).

Żeby zilustrować wcześniejszą wiadomość lub zakres wiadomości w trybie Roleplay, użyj `/illustrate range=12` albo `/illustrate range=12-18`. Zobacz [Lista komend slash](../chats/slash-commands.md).

## Powiązane przewodniki

- [Dostawcy generowania obrazów i konfiguracja](image-providers.md)
- [Profile stylu obrazów](style-profiles.md)
- [Tła scen i galeria](scene-backgrounds.md)
- [Agenci: pomocnicy AI w czatach](../agents/agents-overview.md)
- [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md)
