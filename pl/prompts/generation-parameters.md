# Parametry generowania

Parametry generowania to ustawienia, które decydują o tym, jak model pisze każdą odpowiedź, na przykład **Temperature** (losowość) i **Max output tokens** (maksymalna długość odpowiedzi). Presety i modele dostarczają wartości domyślne, a sekcja **Advanced parameters** (parametry zaawansowane) w **Chat settings** (ustawienia czatu) nadpisuje je dla jednego czatu. Wartości domyślne dobrze sprawdzają się w zwykłym czacie i w trybie Roleplay, więc zmieniaj te ustawienia tylko po to, żeby rozwiązać konkretny problem.

## Gdzie ich szukać

| Co | Gdzie |
| --- | --- |
| Wartości początkowe presetu | **Presets** (presety), otwórz preset, zakładka **Parameters** (parametry) |
| Wartości zapisane przy modelu | **Connections** (Połączenia), otwórz model, sekcja **Default chat parameters** (Domyślne parametry czatu) |
| Nadpisania dla jednego czatu | **Chat settings**, sekcja **Advanced parameters** |

Presety nie ustawiają limitów tokenów kontekstu ani odpowiedzi. Okno kontekstu ustaw w **Connections**, a limity odpowiedzi w **Connections** albo w **Advanced parameters**. Starsze pliki presetów nadal się wczytują, ale ich zapisane limity tokenów są ignorowane. Wbudowany **Marinara's Universal Preset** nie wnosi żadnych parametrów generowania.

Aby nadpisać parametry dla jednego czatu:

1. Otwórz czat.
2. Otwórz **Chat settings**.
3. Znajdź **Advanced parameters** i kliknij, żeby rozwinąć tę sekcję.
4. Znajdź parametr, na przykład **Temperature**, i wpisz nową wartość.
5. Sprawdź mały przełącznik obok jego nazwy. Jeśli jest wyłączony, włącz go. Parametr z wyłączonym przełącznikiem nie jest wysyłany, więc twoja zmiana nic nie da. **Temperature** zaczyna z wyłączonym przełącznikiem (zobacz [Przełącznik Send](#the-send-switch)).

Pojawia się informacja: "Change generation settings for this chat only. Leave these alone unless you know what they do." Sekcja **Advanced parameters** jest dostępna w czatach w trybach Conversation, Roleplay i Game.

## Każdy parametr prostym językiem

Każdy parametr liczbowy ma pole do wpisania wartości i, z wyjątkiem **Min P**, przełącznik Send (zobacz niżej).

| Parametr | Co robi | Zakres |
| --- | --- | --- |
| **Temperature** | Losowość. Niższa wartość daje odpowiedzi bardziej skupione i przewidywalne. Wyższa daje odpowiedzi bardziej kreatywne. Wartość w okolicach 1 to popularny złoty środek. | Od 0 do 2 |
| **Max output tokens** | Najdłuższa odpowiedź, jaką model może napisać w jednej turze. Tokeny to małe kawałki tekstu. Podnieś tę wartość, jeśli odpowiedzi się urywają. | Bez sztywnego górnego limitu |
| **Top P** | Model wybiera tylko spośród najbardziej prawdopodobnych słów, których łączna szansa sięga tej wartości. Przy 1 bierze pod uwagę wszystko. | Od 0 do 1 |
| **Top K** | Ogranicza model do kilku najbardziej prawdopodobnych słów na każdym kroku. 0 wyłącza ten limit. Wiele usług go ignoruje. | Od 0 do 500 |
| **Min P** | Pomija słowa, których prawdopodobieństwo jest mniejsze od tej części prawdopodobieństwa najbardziej prawdopodobnego słowa. 0 wyłącza tę opcję. Parametr jest wysyłany tylko do modelu wbudowanego i własnych serwerów zgodnych z OpenAI, takich jak llama.cpp i KoboldCpp. | Od 0 do 1 |
| **Frequency** | Karze słowa tym mocniej, im częściej już wystąpiły. Wartości dodatnie ograniczają powtarzanie słów. | Od -2 do 2 |
| **Presence** | Karze słowa, które w ogóle się pojawiły. Wartości dodatnie popychają model w stronę nowych tematów. | Od -2 do 2 |

**Frequency** i **Presence** to kary za powtórzenia.

**Reasoning effort** mówi modelowi zdolnemu do myślenia, czyli takiemu, który najpierw rozpisuje problem w ukrytych krokach, ile ma rozumować przed odpowiedzią. Do wyboru są **Off**, **Low**, **Medium**, **High**, **Extra high** i **Maximum**. Gemini Helium ma też **Minimal**. Jeśli model nie przyjmuje wybranego poziomu, Marinara wysyła najbliższy z tych, które ten model przyjmuje. Po wybraniu modelu przyciski noszą nazwy poziomów, które dostaje ten model, więc **Maximum** może się wyświetlać jako **Max**, **Extra high** albo **High**. OpenRouter, NanoGPT i Mistral podają poziomy każdego modelu na swojej liście modeli, a przyciski są z nią zgodne.

- Przy włączonym przełączniku Send wartość **Off** prosi usługę o wyłączenie myślenia, o ile wiadomo, że model to obsługuje. Część modeli nie potrafi wyłączyć myślenia i nadal może zwracać rozumowanie. Gdy myślenia ma nie być, wybierz model, który nie rozumuje.
- Przy wyłączonym przełączniku Send nie jest wysyłana żadna preferencja co do rozumowania, a usługa używa własnego ustawienia domyślnego.

Niektóre modele zawsze myślą, na przykład Mistral 5, Kimi K3 i MiniMax M4. Nie mają przycisku **Off**, a jeśli wcześniej zapisano **Off**, Marinara wysyła **Low**. Wartości **Temperature** i **Top P** są w nich stałe, więc panel pomija oba parametry. MiniMax M4 myśli na poziomie **Max**, gdy nie otrzyma żadnego poziomu.

**Verbosity** ustala, jak długie i szczegółowe mają być odpowiedzi: **None**, **Low**, **Medium** albo **High**. Korzystają z tego tylko niektóre modele.

## Wskazówki dotyczące dostrajania

Zmieniaj po jednym ustawieniu naraz, żeby widzieć, co pomogło. To zasady z doświadczenia, a modele się różnią.

| Problem | Co wypróbować |
| --- | --- |
| Odpowiedzi są sztywne albo powtarzalne | Podnieś nieco **Temperature**, do wartości między 1,1 a 1,3. |
| Odpowiedzi są chaotyczne albo odbiegają od tematu | Obniż **Temperature**, do wartości między 0,7 a 0,9. |
| Odpowiedzi się urywają | Podnieś **Max output tokens**. |
| Postać powtarza te same sformułowania | Podnieś nieco **Frequency** albo **Presence**, do wartości między 0,3 a 0,6. |

Aby zobaczyć, jakie parametry wysłano z daną wiadomością, użyj funkcji **Peek prompt**. Pokazuje złożony prompt, a do tego model, temperaturę, maksymalną liczbę tokenów, poziom rozumowania i więcej.

<a id="the-send-switch"></a>

## Przełącznik Send

Każdy parametr liczbowy poza **Min P**, a także **Reasoning effort** i **Verbosity**, ma obok nazwy mały przełącznik. Nie ma on podpisu. Najedź na niego kursorem, żeby zobaczyć "This parameter is sent to the model" albo "This parameter is not sent to the model."

- Włączony: Marinara dołącza parametr do żądania.
- Wyłączony: Marinara pomija parametr, a usługa używa własnej wartości domyślnej. To co innego niż wartość taka jak 0 czy 1, która nadal mówi usłudze, czego ma użyć. **Min P** nie ma przełącznika: 0 niczego nie wysyła, a każda wyższa wartość jest wysyłana do usług, które ją obsługują (zobacz tabelę powyżej).

Korzystaj z niego, gdy usługa zgłasza, że dwóch ustawień nie można używać razem (wyłącz jedno z nich), albo gdy komunikat błędu mówi, że parametr nie jest akceptowany (wyłącz go) lub jest wymagany (włącz go).

W sekcji **Advanced parameters** czatu domyślnie wysyłane są tylko **Max output tokens** i **Reasoning effort**.

## Wartości domyślne

To wartości, które pokazuje edytor, a nie zawsze te, które są wysyłane. Bez presetu generowanie zaczyna się od 4096 tokenów odpowiedzi, przed nadpisaniami modelu i czatu. Wiersz **Effective** (obowiązująca wartość) pokazuje wynikową wartość.

| Parametr | Wartość początkowa | Wysyłane domyślnie |
| --- | --- | --- |
| Temperature | 1 | Nie |
| Max output tokens | 4096 w trybie Conversation, 8192 w trybie Roleplay; bez nadpisania w trybie Game | Tak |
| Top P | 1 | Nie |
| Top K | 0 (wyłączone) | Nie |
| Min P | 0 (wyłączone) | Nie; wartość powyżej 0 jest wysyłana tam, gdzie Min P jest obsługiwane |
| Frequency | 0 | Nie |
| Presence | 0 | Nie |
| Reasoning effort | Maximum | Tak |
| Verbosity | High | Nie |

Wartość nadal widnieje w polu, gdy przełącznik Send jest wyłączony. Nie jest wysyłana, dopóki go nie włączysz.

## Prefille i znaczniki myślenia

**Assistant prefill** (wstępny tekst odpowiedzi asystenta) to opcjonalny tekst dodawany na początku odpowiedzi AI. Zostaw to pole puste, chyba że model obsługuje tę funkcję.

- Jest wysyłany jako ostatni, po twojej wiadomości i po każdej instrukcji, która po niej następuje.
- Jeśli czat kończy się odpowiedzią AI, a **Post-processing messages** (przetwarzanie wiadomości) ma wartość **Apply** (zastosowanie), prefill zostaje dodany na końcu tej odpowiedzi.
- Niektóre modele odrzucają prompt, który kończy się słowami samego AI, w tym **Claude (Subscription)** z dowolnym modelem. W ich przypadku Marinara dodaje prefill na początku ostatniej odpowiedzi AI, więc nowa odpowiedź nie zaczyna się od niego.
- W czacie, w którym nie ma jeszcze odpowiedzi AI, prefill jest wysyłany na końcu jako twoja wiadomość.

**Assistant reasoning prefill** (wstępne rozumowanie asystenta) to opcjonalny ukryty tekst dodawany na początku rozumowania AI, przed widoczną odpowiedzią. Używaj go tylko z modelami, które obsługują osobny prefill rozumowania, takimi jak Kimi K3. Można go używać razem z **Assistant prefill**.

Pole **Thinking tags** (znaczniki myślenia) mówi aplikacji Marinara Engine, jak model oznacza ukryte rozumowanie w zwykłym tekście, dzięki czemu Marinara może schować to rozumowanie pod **View model thoughts** (podgląd myśli modelu). Wpisz jedno opakowanie w każdej linii, z miejscem na ukryty tekst pośrodku. Popularne opakowania, takie jak think, thinking, thought, pipe, channel i pary nawiasów, są już rozpoznawane. To pole jest potrzebne tylko przy nietypowym opakowaniu.

## Custom parameters

Pole **Custom parameters** (parametry własne) pozwala dodać surowe ustawienia, dla których Marinara nie ma osobnego pola. Wpisz obiekt JSON, a Marinara scali go z żądaniem.

- Zapisane jako wartości domyślne modelu są wysyłane przy każdym generowaniu tekstu, które korzysta z tego modelu: w trybach Conversation, Roleplay i Game, w zakładce Noodle, przy podsumowaniach, agentach i zainstalowanych pakietach agentów. Dotyczy to również własnych endpointów na twoim komputerze.
- Custom parameters ustawione dla czatu są dodawane w tym czacie i mają pierwszeństwo przed pasującymi kluczami zapisanymi przy modelu.
- Zły klucz może sprawić, że usługa odrzuci żądanie. Pisz `true`, `false` i `null` małymi literami. Zostaw to pole puste, chyba że przewodnik usługi każe dodać klucz.

## Service tier

Ustawienie **Service tier** (poziom usługi) pojawia się tylko wtedy, gdy konto czatu korzysta z usługi OpenRouter lub NanoGPT. Decyduje o tym, jak usługa kieruje twoje żądanie. **Default** nie wysyła żadnego poziomu. **Flex** bywa tańsze i wolniejsze. **Priority** bywa szybsze i droższe.

## Save as connection default

Na dole sekcji **Advanced parameters** przycisk **Save as connection default** (zapisanie jako domyślne dla połączenia) zapisuje bieżące wartości przy modelu. Nowe czaty korzystające z tego modelu zaczynają wtedy od tych wartości. Przycisk pojawia się tylko przy zapisanym, zwykłym modelu. Jest ukryty przy losowej puli i przy wbudowanym modelu.

**Reset to defaults** (przywrócenie wartości domyślnych) kasuje wszystkie zmiany wprowadzone w tym czacie i przywraca czatowi odziedziczone ustawienia. Odziedziczone przełączniki Send podążają za wybranym modelem. Przełącznik Send zmieniony samodzielnie pozostaje nadpisaniem czatu, dopóki go nie zresetujesz.

## Jak nakładają się i nadpisują wartości domyślne

Marinara ustala każdy parametr według tej listy. Późniejsze pozycje nadpisują wcześniejsze.

1. Sekcja **Parameters** presetu albo wbudowane wartości domyślne, gdy nie używasz presetu. Limit odpowiedzi zaczyna się od 4096 tokenów, bo presety nie mogą ustawiać limitów odpowiedzi. W trybie Roleplay **Prompt preset override** (zastąpienie presetu promptu) modelu ma pierwszeństwo przed presetem wybranym w czacie.
2. Sekcja **Default chat parameters** modelu.
3. Sekcja **Advanced parameters** tego czatu.
4. Limity odpowiedzi. Tryb Game stosuje znany limit odpowiedzi modelu, a ustawienie **Max output tokens override** (nadpisanie maksymalnej liczby tokenów odpowiedzi) zapisane przy modelu ogranicza żądania w każdym trybie. Dostępny kontekst może dodatkowo zmniejszyć budżet.

Wiersz **Effective** obok parametru pokazuje używaną wartość i warstwę, z której pochodzi, na przykład **Effective: 16384 · this chat** albo **Effective: 4096 · output token cap**, gdy obowiązuje limit zapisany przy modelu. Wyłączony przełącznik Send pokazuje **not sent**. Usługi nadal mogą wymagać parametrów lub dostosowywać nieobsługiwane wartości. Custom parameters i dopasowanie do kontekstu mogą zmienić ostateczne żądanie. Zresetowanie parametrów czatu usuwa tylko nadpisanie tego czatu (pozycja 3). Wartość pochodzi wtedy z **Default chat parameters** modelu, jeśli są ustawione, a w przeciwnym razie z presetu. Limity odpowiedzi (pozycja 4) nadal obowiązują potem.

Żaden tryb nie nakłada na to własnych wartości. [Scena](../roleplay/scenes.md) korzysta z tych warstw tak jak każdy czat w trybie Roleplay. Tryb Game używa zapisanych parametrów modelu i czatu bez wymuszania próbkowania, rozumowania ani minimalnej długości odpowiedzi.

## Część modeli ignoruje część parametrów

Nie każdy model przyjmuje każdy parametr. Gdy Marinara wie, że model ignoruje lub odrzuca dane ustawienie, pomija je w żądaniu i ukrywa jego kontrolkę. Zdarza się to często przy modelach rozumujących, które odrzucają ustawienia próbkowania, takie jak temperatura. Na przykład modele Gemini 3 i Gemini 4 nie przyjmują **Temperature**, **Top P**, **Top K**, **Frequency** ani **Presence**.

Niektóre usługi blokują też ustawienie, nawet jeśli sam model je przyjmuje. OpenRouter podaje, co przyjmuje każdy model, a Marinara ukrywa resztę. Inne usługi informują o tym dopiero przez odrzucenie żądania. Jeśli odmowa wskazuje jedno z tych ustawień, Marinara wysyła wiadomość ponownie bez niego, żeby odpowiedź mimo wszystko dotarła, i od tej pory pomija to ustawienie dla tej usługi i tego modelu. Jego kontrolka jest ukryta tak jak pozostałe. Marinara pamięta o tym przez 30 dni. Ustawienie dodane samodzielnie w Custom parameters jest zawsze wysyłane dokładnie w zapisanej postaci.

Przy modelu z automatycznym routingiem, który za każdym razem zmienia model udzielający odpowiedzi, parametry mogą zachowywać się inaczej z tury na turę. Wybierz jeden stały model, żeby zachowanie było stabilne.

<a id="parameters-for-agents"></a>

## Parametry agentów

Wywołania agentów korzystają z **Default chat parameters** zapisanych przy modelu, na którym działają: to własny model agenta, potem model z zadaniem **Agents** (agenci), a potem model czatu. Przełączniki Send i limity modeli działają tak samo jak przy odpowiedzi na czacie. Zasady poniżej wyjaśniają, kiedy agenci korzystają z **Advanced parameters** czatu.

W trybie Roleplay opcja **Reasoning effort** czatu i jej przełącznik Send dotyczą również **Prompt model** agenta Illustrator. Jeśli ustawisz tę opcję, korzystają z niej automatyczne ilustracje, polecenia narratora i ilustracje tworzone ręcznie. Model zapasowy korzysta z własnego zapisanego poziomu, jeśli go ma.

- **Wysyłane do agentów:** Temperature, Top P, Top K, Frequency, Presence, Reasoning effort, Verbosity, Service tier, Custom parameters, własne nagłówki oraz dodatkowe parametry, takie jak Top A albo ziarno losowości, dodane w **Settings** (Ustawienia), potem **Advanced** (zaawansowane), a następnie **Parameters**. Parametr z wyłączonym przełącznikiem Send nie jest wysyłany.
- **Niewysyłane do agentów:** Max output tokens, sekwencje zatrzymania, prefille, Thinking tags i inne ustawienia formatu promptu. Każdy agent zachowuje własne **Max output tokens**.
- **Temperature:** agent korzysta z temperatury zapisanej przy modelu albo z 0,7, gdy nie zapisano żadnej. Beholder zawsze używa 0, a moduł piszący prompty dla agenta Illustrator używa własnej wartości. Podczas odpowiedzi na czacie agenci na modelu czatu przyjmują temperaturę i przełączniki Send ustalone przez czat. Ponowienia korzystają z wartości zapisanych przy modelu.
- **Reasoning effort:** wybrany poziom albo **Off** dotyczy każdego agenta na tym modelu, jeśli model przyjmuje to ustawienie. **Use custom defaults for this model** (własne wartości domyślne dla tego modelu) ustawia początkowo Reasoning effort na **Maximum** w większości usług (**Default** w Codex), więc agenci myślą na najwyższym poziomie, co trwa dłużej i kosztuje więcej. Wybierz niższy poziom albo wyłącz przełącznik Send tego parametru, żeby agenci myśleli mniej. Bez zapisanego poziomu agenci odpowiadający w JSON proszą o wyłączenie myślenia, a pozostali zostawiają ustawienie domyślne modelu. Gemini 4 Argon i Carbon nie potrafią wyłączyć myślenia, więc w Google AI Studio i Vertex ich agenci wysyłają zamiast tego **Medium**, a agenci modeli Gemini 4 Hydrogen, Gemini 4 Neon i Gemini Helium wysyłają **High**.
- **Dodatkowe miejsce na myślenie:** gdy model ma zapisany Reasoning effort albo jest to Gemini 4 Argon, Carbon, Hydrogen lub Neon albo Gemini Helium, Marinara dodaje miejsce na myślenie ponad **Max output tokens** agenta, w granicach limitu odpowiedzi zapisanego przy modelu, jego własnego limitu i wolnego kontekstu. Własny endpoint dostaje je nawet wtedy, gdy nie wysyła poziomu.

Zainstalowane pakiety agentów korzystają z tych samych zapisanych wartości. Wartość, którą model zapisuje i wysyła, zastępuje tę, o którą prosi pakiet, a wszystko, co nie jest ustawione, zachowuje ustawienie pakietu. **Reasoning effort** albo **Max output tokens** wyłączone przy modelu nie są wysyłane, nawet jeśli pakiet o nie prosi. Temperature i Verbosity są początkowo wyłączone, więc zostaje własna wartość pakietu.

Planowanie sceny i podsumowanie, które zapisuje **Zakończ scenę**, tak samo korzystają z wartości zapisanych przy modelu. Planowanie zachowuje własny limit 16384 tokenów odpowiedzi, chyba że model zapisuje większy, więc mała zapisana wartość **Max output tokens** nie ucina planu.

## Limity historii czatu

Te ustawienia w sekcji **Advanced parameters** określają, ile historii czatu zawiera każdy prompt. Nie są wysyłane do modelu jako parametry.

### Limit wiadomości w kontekście

Ustawienie **Limit context messages** (limit wiadomości w kontekście; podpisane też jako **Context message limit**) wysyła tylko ostatnie N wiadomości zamiast całego czatu. Domyślnie jest wyłączone. Po włączeniu licznik startuje od 50, a ustawić można wartość od 1 do 9999. Włączenie limitu włącza też opcję **Usuwaj stare wiadomości partiami** z wartością 10, chyba że rozmiar partii został już ustawiony, ponieważ limit usuwający jedną wiadomość przy każdej odpowiedzi uniemożliwia ponowne wykorzystanie historii z pamięci podręcznej promptów. Mniejsza liczba obniża koszt i przyspiesza działanie, a AI pamięta mniej.

W czacie w trybie Roleplay z włączoną funkcją **Advanced memory recall** (zaawansowane przywoływanie pamięci) ten limit nie jest używany. Advanced memory recall ustala, ile historii jest wysyłane, za pomocą ustawienia **Maximum allowed context before compression (tokens)** (maksymalny kontekst przed kompresją). Aby wysyłać mniej, zmniejsz to ustawienie w **Chat settings → Memory recall**. Zobacz [Advanced memory recall](../agents/advanced-memory.md).

<a id="drop-old-messages-in-steps"></a>

### Usuwanie starych wiadomości partiami

Opcja **Usuwaj stare wiadomości partiami** jest domyślnie wyłączona. Po jej włączeniu Marinara usuwa stare wiadomości z promptu w grupach o tej wielkości zamiast po jednej przy każdej odpowiedzi. Początkowa wartość to 10, a ustawić można od 2 do 100.

Bez tej opcji długi czat usuwa najstarszą wiadomość przy każdej odpowiedzi po osiągnięciu limitu. Początek historii zmienia się wtedy co turę, więc pamięć podręczna promptów nie może go ponownie wykorzystać. Przy partii 10 wiadomości historia zachowuje ten sam początek przez około dziesięć nowych wiadomości, a potem usuwa dziesięć naraz. Większość odpowiedzi korzysta z historii zapisanej w pamięci podręcznej, a mniej więcej co dziesiąta zapisuje nową pamięć podręczną. Informacje o pozostałej części promptu znajdziesz w sekcji [Kolejność sekcji a pamięć podręczna promptów](presets.md#order-sections-for-prompt-caching).

Dotyczy to każdego miejsca, w którym odcinane są stare wiadomości:

- **Ogranicz wiadomości w kontekście**.
- Rozmiaru kontekstu połączenia, gdy prompt jest zbyt długi, żeby się zmieścić.
- **Maks. liczba wiadomości** w sekcji Chat history presetu.
- Podsumowanych wiadomości, gdy włączona jest opcja **Ukrywaj podsumowane wiadomości**. Tutaj partią jest samo podsumowanie: podsumowane wiadomości są usuwane z Chat history dopiero w turze, w której zapisuje się nowe podsumowanie, czyli wtedy, gdy i tak zmienia się Past Events. Między podsumowaniami początek historii pozostaje bez zmian.

Koszt: tuż po usunięciu partii AI widzi nawet o tyle mniej starych wiadomości, niż mogłoby się zmieścić. Partia większa niż połowa wartości **Ogranicz wiadomości w kontekście** jest liczona jako połowa limitu, więc nigdy nie pozostawia tylko kilku wiadomości. Zaawansowane przywoływanie pamięci ustala rozmiar historii na podstawie scen, dlatego to ustawienie jest ukryte, gdy ta funkcja jest włączona.

Gdy automatyczne podsumowania ukrywają podsumowane wiadomości, ustaw **Ogranicz wiadomości w kontekście** co najmniej na sumę następujących wartości: **Końcówka ostatnich wiadomości**, licznik **Co** podsumowania, dwie wiadomości na każdą odpowiedź w **Czytaj wstecz**, jedna na wiadomość, na którą powstaje odpowiedź, oraz rozmiar partii. Przy końcówce 10, wartości Co 5, Czytaj wstecz 1 i partii 10 daje to 28. Niższy limit usuwa wiadomości między podsumowaniami, a każde usunięcie oznacza kolejne przepisanie pamięci podręcznej. Sekcja Parametry zaawansowane pokazuje tę liczbę, gdy limit jest od niej niższy.

Przy włączonej funkcji **Przywoływanie pamięci** wiadomości są zapisywane do późniejszego przywołania, gdy wyjdą poza limit. Przy włączonym usuwaniu partiami zaczyna się to o jedną partię wcześniej, więc wiadomość usuniętą wcześniej w ramach partii nadal można przywołać.

### Exclude past reasoning

Ustawienie **Exclude past reasoning** (pomijanie wcześniejszego rozumowania) jest domyślnie włączone. Trzyma zapisane rozumowanie z wcześniejszych tur z dala od nowych promptów. Zostaw je włączone, chyba że masz wyraźny powód, żeby podawać modelowi stare rozumowanie z powrotem.

Po jego wyłączeniu pojawia się **Past reasoning blocks** (bloki wcześniejszego rozumowania). Domyślna wartość to 1, która zachowuje najnowszy dostępny blok rozumowania. Wartość 0 dołącza wszystkie dostępne bloki. Nie usuwa to zapisanych myśli, a ponownie wysłać można tylko rozumowanie obsługiwane przez bieżący model.

## Image captioning

Ustawienie **Image captioning** (opisywanie obrazów) sprawia, że Marinara opisuje słowami każdy załączony obraz, korzystając z innego modelu, zamiast wysyłać sam obraz. Używaj go przy modelach, które nie widzą obrazów. Domyślnie jest wyłączone.

1. W sekcji **Advanced parameters** włącz **Image captioning**.
2. Wybierz model z listy rozwijanej **Captioning model** (model do opisywania obrazów).
3. Opcjonalnie edytuj **Prompt opisywania obrazów**, czyli instrukcje wysyłane razem z każdym obrazem. Przycisk resetowania albo wyczyszczenie pola przywraca prompt odczytywania obrazów wspólny dla całej aplikacji. Prompt jest zapisywany tylko dla tego czatu, a **Zapisz jako domyślne dla połączenia** go nie kopiuje.

Sekcja pojawia się też, gdy przełącznik jest wyłączony, ale na karcie **Jobs** (zadania) panelu **Connections** ustawiono model **Image reading** (odczytywanie obrazów): ten model opisuje wtedy obrazy z tego czatu, gdy jego własny model nie potrafi ich zobaczyć.

<a id="what-the-reading-model-is-asked"></a>

### O co pytany jest model odczytujący obrazy

W panelu **Connections** otwórz zakładkę **Jobs** (Zadania), a potem kliknij ikonę suwaków obok **Image reading**. Możesz też wybrać **Image reading settings** (ustawienia odczytywania obrazów) pod listą modeli w oknie **Model for Image reading** (model dla odczytywania obrazów). Te ustawienia dotyczą wszystkich czatów:

- **Instrukcje**: prompt systemowy wysyłany z każdym obrazem. Własny **Prompt opisywania obrazów** czatu go zastępuje.
- **Żądanie**: wiadomość wysyłana z każdym obrazem. `{{filename}}` zostaje zastąpione nazwą pliku obrazu.
- **Długość odpowiedzi (tokeny)**: domyślnie 700. Model myślący zużywa część tego limitu na myślenie, więc daj mu więcej miejsca (albo wyłącz myślenie), jeśli opisy wracają puste lub ucięte. Limit **Maks. liczba tokenów odpowiedzi** ustawiony w modelu nadal obowiązuje.
- **Temperatura**: domyślnie 0,2.

Pola **Instrukcje** i **Żądanie** mają przycisk resetowania, który przywraca wbudowany tekst. Wyczyść **Długość odpowiedzi** lub **Temperatura**, żeby ponownie używać wbudowanej wartości. Jeśli lokalny model dobrze opisuje obraz przy bezpośrednim pytaniu, ale nie przez aplikację Marinara, skopiuj używany bezpośrednio prompt systemowy i pytanie do pól **Instrukcje** i **Żądanie**. Myśli modelu wplecione w tekst (`<think>…</think>`) są usuwane z opisu.

Jeśli to nie zadziałało: gdy opisywanie się nie uda, bo model używany do opisów jest uszkodzony, został usunięty albo nic nie zwraca, odpowiedź zatrzymuje się z błędem **Image captioning failed**. Marinara nie wysyła wtedy zamiast tego samego obrazu. Napraw lub zmień model do opisywania obrazów albo wyłącz **Image captioning**.

## Powiązane przewodniki

- [Edytor presetów i menedżer promptów](presets.md)
- [Peek prompt: zobacz, co dostał model AI](../chats/peek-prompt.md)
- [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md)
