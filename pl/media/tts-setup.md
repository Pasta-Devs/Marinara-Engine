# Konfiguracja syntezy mowy (TTS)

Synteza mowy (TTS) czyta na głos wiadomości czatu i narrację gry. Z tego przewodnika dowiesz się, jak ją włączyć, wybrać usługę głosową i głosy, ustawić automatyczne odtwarzanie i korzystać ze sterowania przy pojedynczej wiadomości.

## Szybki start

1. Kliknij **Connections** na górnym pasku, a potem **Add**.
2. Kliknij filtr **Voice** (głos), wybierz usługę i wklej klucz w polu **API key** (klucz API). Kliknij **Connect**.
3. Pod **Found in … — use it for:** zaznacz **Voice**, a potem kliknij **Done**. Wybór modelu dla Voice włącza syntezę mowy.
4. Kliknij ikonę suwaków obok **Voice** w zakładce **Jobs** (zadania), a potem **Preview** (Odsłuchaj), aby usłyszeć próbkę. W czacie kliknij **More actions** (więcej działań) pod wiadomością, a potem **Speak** (Mów).

## Włączanie syntezy mowy

Wybór modelu dla zadania **Voice** włącza syntezę mowy. Samo włączenie nie sprawia, że Marinara zaczyna cokolwiek czytać na głos. W menu **More actions** każdej wiadomości pojawia się **Speak**, a do tego opcje **Auto-play** (automatyczne odtwarzanie). Nadal to ty wybierasz, co i kiedy ma być czytane.

1. Kliknij **Connections** na górnym pasku, a potem otwórz zakładkę **Jobs** (zadania). Znajdź **Voice**.
2. Kliknij wiersz i wybierz model lub usługę głosową. Wiersz pokazuje twój wybór.
3. Kliknij ikonę suwaków w wierszu, by otworzyć ustawienia głosu. Jeśli nie masz jeszcze konta głosowego, kliknij **Add** w wierszu lub dodaj konto zgodnie z instrukcją szybkiego startu.
4. Aby wyłączyć syntezę mowy, kliknij wiersz i wybierz **Turn voice off** (wyłącz głos). Wiersz pokaże **Off**, a nic nie będzie czytane na głos.

Usługa głosowa wytwarza dźwięk. Marinara obsługuje następujące usługi:

- **OpenAI-compatible**: dowolny serwer naśladujący format TTS od OpenAI albo, do 6 stycznia 2027 roku, samo OpenAI.
- **OpenRouter**, **Mistral** i **NanoGPT**: konto, którego już używasz do czatu, potrafi też mówić. Dostępne głosy zależą od usługi i modelu.
- **ElevenLabs**: usługa głosowa ElevenLabs.
- **PocketTTS**: darmowy serwer głosowy uruchamiany na własnym komputerze.
- **xAI Voice**: usługa głosowa xAI.
- **Built-in model (TTS)** (model wbudowany): darmowy model głosu, który Marinara sama pobiera i uruchamia, na komputerze zdolnym go uruchomić.

Marinara zapisuje głosy, prędkość i inne ustawienia mowy osobno dla każdego konta, a także dla **Local PocketTTS** (lokalny PocketTTS) i **Built-in model (TTS)**, które nie wymagają konta. Po powrocie do danej usługi przywraca jej wcześniejsze ustawienia. Usługa, której jeszcze nie skonfigurowano, zaczyna od wartości domyślnych.

Żądania przechodzą przez własny serwer aplikacji Marinara Engine. Klucz API jest przechowywany na serwerze w postaci zaszyfrowanej. Po zapisaniu klucza pole pokazuje tylko jego cztery ostatnie znaki, a pełny klucz nigdy nie wraca do przeglądarki.

<a id="use-an-audio-connection"></a><a id="use-a-voice-model-from-an-account"></a>
### Korzystanie z modelu głosu z konta

Jeśli masz już konto z modelami głosu (zobacz [Obsługiwani dostawcy AI](../connections/providers-reference.md#audio)), nie musisz ponownie wpisywać jego danych. Jego modele głosu pojawiają się w selektorze **Voice**.

1. Kliknij **Voice** w zakładce **Jobs** i wybierz model.
2. Kliknij ikonę suwaków w wierszu. Wybierz głosy i pozostałe ustawienia.

Marinara używa adresu, klucza, modelu oraz wartości **Request timeout (seconds)** (limit czasu żądania w sekundach) z konta, więc ustawienia głosu nie pokazują tych pól. Klucz pozostaje na koncie i nigdy nie jest kopiowany do ustawień głosu ani wysyłany do przeglądarki. Zmiany konta, np. nowy klucz, obowiązują od razu.

Głosy, prędkość i inne ustawienia mowy zapisują się osobno dla każdego konta. Dwa konta tego samego typu ich nie współdzielą.

Jeśli wybrane konto zostanie usunięte lub nie będzie działać, wiersz pokaże **The voice account is missing** (brakuje konta głosowego). Nic nie będzie odczytywane, aż wybierzesz inny model głosowy. Marinara nie przełącza modelu samodzielnie.

<a id="set-the-address-key-and-model"></a>

## Ustawianie adresu, klucza i modelu

Okno **Add account** pyta tylko o klucz lub adres. Aby zmienić je później, kliknij **⋯** przy koncie w **Connections**, a potem **Edit account**.

1. Sprawdź **Address** (adres). Przy usługach ze stałym adresem jest on w sekcji **More options** (więcej opcji). Każda usługa uzupełnia domyślny adres z tabeli poniżej. Zmieniaj go tylko przy użyciu proxy albo własnego serwera. Przy **OpenAI-compatible** adresem może być adres `/v1` serwera albo jego pełny adres URL mowy zakończony na `/audio/speech`.
2. Sprawdź **API key**. Zapisany klucz pokazuje cztery ostatnie znaki. Aby go zmienić, kliknij **Replace** (zastąp) i wklej nowy klucz.
3. Wybierz model lub wpisz identyfikator innego modelu obsługiwanego przez usługę.

| usługa głosowa | Domyślny Address | Model domyślny | Głos domyślny |
| --- | --- | --- | --- |
| OpenAI-compatible | `https://api.openai.com/v1` | `tts-1` | `alloy` |
| ElevenLabs | `https://api.elevenlabs.io` | `eleven_multilingual_v2` | brak, trzeba wybrać samodzielnie |
| PocketTTS | `http://localhost:8000` | `pocket-tts` | `alba` |
| xAI Voice | `https://api.x.ai/v1` | `grok-tts` | `eve` |

> **Uwaga:** 6 stycznia 2027 roku OpenAI wyłączy modele `tts-1`, `tts-1-hd` i `gpt-4o-mini-tts`, a innego modelu dla tego formatu nie oferuje. Jeśli mowę generuje u ciebie samo OpenAI, wybierz wcześniej inną usługę głosową. Twojego własnego serwera to nie dotyczy i może on zachować nazwę `tts-1`. Zobacz [terminy wyłączenia modeli OpenAI](https://developers.openai.com/api/docs/deprecations).

W przypadku źródła **ElevenLabs** lista **Model** wczytuje modele mowy dostępne na twoim koncie. Wybierz zwykły model mowy. Identyfikatory modeli zawierające `ttv` należą do modeli projektowania głosu, które nie potrafią czytać tekstu. Po wyborze takiego modelu odtwarzanie kończy się błędem z informacją, że trzeba użyć modelu mowy.

### PocketTTS

PocketTTS nie jest wbudowany w aplikację Marinara Engine. Zainstaluj osobno [oficjalny serwer PocketTTS](https://github.com/kyutai-labs/pocket-tts) i uruchom go poleceniem `uvx pocket-tts serve`. Marinara nie pobiera go ani nim nie zarządza. Oficjalny serwer używa `http://localhost:8000`. Zostaw tę wartość **Address**, chyba że zmienisz host lub port. Marinara wykrywa oficjalne wieloczęściowe API `/tts`. Własne adresy [adaptera PocketTTS zgodnego z OpenAI](https://github.com/teddybear082/pocket-tts-openai_streaming_server) nadal działają.

<a id="your-own-speech-server"></a>
### Własny serwer mowy

Użyj opcji **Own speech server** (własny serwer mowy) dla serwera mowy, który uruchamiasz samodzielnie i który przyjmuje format mowy OpenAI, na przykład Kokoro albo AllTalk. Marinara go nie instaluje ani nie uruchamia.

1. Kliknij **Connections** na górnym pasku, a potem **Add**.
2. Kliknij filtr typu **Voice**, a potem **Own speech server**. Ma etykietę **Self-hosted** (samodzielnie hostowane).
3. Wpisz adres w polu **Server address** (adres serwera). Może to być adres `/v1` serwera, na przykład `http://localhost:8880/v1`, albo jego pełny adres URL mowy zakończony na `/audio/speech`.
4. Jeśli serwer wymaga klucza, wklej go w pole **API key (optional)** (klucz API, opcjonalnie). Kliknij **Connect**.
5. Pod **Found in … — use it for:** zaznacz **Voice**, a potem kliknij **Done**.

Adres zakończony na `/audio/speech` jest używany do mowy dokładnie tak, jak go wpiszesz. Do ścieżki każdego innego adresu Marinara dopisuje `/audio/speech`. Parametry zapytania, takie jak `?api-version=2`, zostają w każdym żądaniu. Lista głosów i lista modeli pochodzą z tego samego serwera.

Jeśli to nie zadziałało: błąd z komunikatem "TTS provider unreachable" oznacza, że Marinara nie mogła połączyć się z serwerem. Sprawdź, czy serwer działa i czy host i port w polu **Server address** są poprawne.

<a id="request-timeout"></a>
### Limit czasu żądania

Zwiększ **Request timeout (seconds)** w sekcji **More** (więcej) w oknie **Voice settings** (ustawienia głosu). Otworzysz je ikoną suwaków obok **Voice** w zakładce **Jobs**. Domyślnie Marinara czeka 60 sekund na kwestię. Lokalny serwer, zwłaszcza na laptopie, może potrzebować więcej czasu. Dopuszczalny zakres to od 10 do 3 600 sekund.

Konto Audio ma własny **Request timeout (seconds)** poniżej **Default voice** w oknie **Edit model** oraz w **Voice settings**. Czaty odczytywane przez to konto, również gdy jest wybrane dla zadania **Voice**, używają jego limitu. Limit w **Voice settings** obejmuje mowę odtwarzaną w tym oknie, także **Preview**. Komunikat po przekroczeniu limitu podaje czas oczekiwania i ustawienie, które należy zwiększyć.

## Wybór głosów

Każdy mówca używa **Shared voice**, dopóki nie przypiszesz osobnego głosu postaci lub personie. Obie opcje są w sekcji **Who speaks** (kto mówi) w oknie **Voice settings**.

<a id="one-voice-for-all"></a>

### Jeden głos dla wszystkich

Wybierz głos w polu **Shared voice** (wspólny głos). Aby pobrać listę głosów usługi, kliknij **Refresh voices from provider** (odświeżenie głosów od dostawcy, ikona okrągłej strzałki). Przed nawiązaniem połączenia aplikacja pokazuje krótką wbudowaną listę, żeby pole nie było puste. ElevenLabs nie ma wbudowanej listy. Jeśli ElevenLabs, NanoGPT, OpenRouter lub Mistral zwróci błąd, Marinara go pokazuje.

Niektóre modele OpenRouter, na przykład Fish S3 Pro, nie podają listy głosów. Marinara nie wysyła wtedy żadnego głosu, a model mówi własnym.

Oficjalny serwer PocketTTS nie ma punktu końcowego listy głosów, więc Marinara pokazuje wbudowane głosy i zachowuje obok listy pole tekstowe na inną wbudowaną nazwę lub obsługiwany URL głosu. Zgodne serwery adapterów mogą zwracać własną listę i przyjmować własne identyfikatory lub ścieżki.

W przypadku źródła **ElevenLabs** wybór głosu jest obowiązkowy. Marinara wczytuje całą bibliotekę konta: głosy osobiste, głosy przestrzeni roboczej, zapisane i domyślne. Okno wyboru ma pole wyszukiwania i licznik wczytanych głosów. Na starcie widnieje w nim "Select an ElevenLabs voice", a odtwarzanie jest zablokowane do czasu wybrania prawdziwego głosu.

Jeśli nie wczyta się żaden głos ElevenLabs, w każdym miejscu wyboru głosu zamiast listy pojawia się pole na identyfikator głosu. Dzieje się tak, gdy brakuje klucza API, żądanie się nie powiedzie albo na koncie nie ma głosów. Identyfikator głosu to kod, który ElevenLabs nadaje każdemu głosowi. Aby go znaleźć, otwórz **My Voices** (moje głosy) na stronie ElevenLabs, kliknij trzy kropki przy głosie, a potem **Copy voice ID** (kopiuj ID głosu).

> **Uwaga:** Domyślne głosy ElevenLabs (Default voices) przestaną działać 31 grudnia 2026 roku. Jeśli masz zapisany taki głos, wybierz wcześniej inny. Marinara nie zmienia zapisanych głosów. Listę domyślnych głosów i proponowanych zamienników ElevenLabs podaje na stronie [What are Default voices?](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices).

### Głosy wybrane dla postaci i person

1. W ramce **Character and persona voices** (głosy postaci i person) kliknij **Add voice** (dodanie głosu).
2. Wskaż postać lub personę na liście po lewej, a głos na liście po prawej.
3. Powtórz to dla każdej z nich.

Głos postaci możesz też wybrać w sekcji **Voice** w **Character editor**. To ustawienie zmienia ten sam wpis co **Voice settings**. Gdy postacie dzielą głos, sekcja pokazuje **All characters share one voice right now.** Kliknij **Use a voice per character**, a potem wybierz głos. **Open Text to speech settings** otwiera okno **Voice settings**. **Refresh** w **Character and persona voices** pobiera listę ponownie. Najpierw utwórz postać lub personę. Jeśli nie masz żadnej, przycisk ma napis **Create character** (utwórz postać).

Postać bez własnego głosu korzysta z głosu karty o pasującej nazwie, na przykład oryginału kopii AU. W przeciwnym razie używa wspólnego głosu. Zobacz [Tworzenie i edycja postaci](../characters/creating-and-editing-characters.md).

Kwestia zaczynająca się od imienia postaci z czatu lub twojej persony i dwukropka, na przykład `Lilya: I was hoping you'd stop by!`, jest odczytywana głosem tej postaci, a imię i dwukropek są pomijane. Tak samo działa **Convo display name** (nazwa wyświetlana w trybie Conversation) postaci.

### Głos narratora

Narracja to tekst, którego nie wypowiada żadna konkretna postać, na przykład opis sceny albo kwestie mistrza gry.

1. W ramce **Narrator voice** (głos narratora) włącz **Use separate narrator voice** (osobny głos narratora).
2. Zostaw **Narrator source** (źródło narratora) na **Same as character voices** (tak jak głosy postaci) albo wybierz inny model głosu do narracji.
3. Wybierz głos.

Marinara używa głosu narratora, gdy mówiącym w danej kwestii jest Narrator, GM, Game Master albo System, w wiadomościach trybu Roleplay i trybu Conversation, w narracji, którą **Roleplay speaker extractor** (rozpoznawanie mówców w trybie Roleplay) oddziela od dialogu, a także w narracji trybu Game mode bez wskazanego mówcy. Przy źródle ElevenLabs wybierz tu głos narratora. Jeśli zostawisz to pole puste, narracja korzysta z głosu zastępczego tylko wtedy, gdy ustawiony jest głos globalny.

**Narrator source** zawiera modele głosu z twoich kont Audio oraz usługi głosowe, które selektor **Voice** oznacza jako **This device** (to urządzenie), na przykład **Local PocketTTS** (lokalny PocketTTS) oraz, po pobraniu wbudowanego modelu głosu, **Built-in model (TTS)** (model wbudowany). Narrację czyta wtedy to źródło głosem wybranym poniżej, a postacie i persony zachowują główny model głosu. Na przykład model wbudowany może za darmo czytać narrację, a ElevenLabs dialogi. Jeśli zostawisz pole głosu puste, narracja używa domyślnego głosu tego źródła. ElevenLabs nie ma własnego, więc przy ElevenLabs wybierz tu głos albo ustaw **Default voice** w jego modelu. Jeśli głosu nie ma, narracja wraca do modelu głosów postaci.

Jeśli to konto zostanie usunięte albo to źródło przestanie być dostępne, na przykład po usunięciu modelu wbudowanego, narracja wraca do modelu głosów postaci i do głosu narratora. **Voice settings** informuje o tym pod **Narrator source**, dopóki nie wybierzesz innego źródła.

<a id="random-npc-voices"></a>
### Losowe głosy postaci NPC

To ustawienie przydziela pobocznym postaciom w grze, które śledzi tryb Game mode, jeden z zaznaczonych przez ciebie głosów. W trybie Conversation nie ma żadnego efektu. W trybie Roleplay działa tylko przy włączonej opcji **Roleplay speaker extractor** i tylko dla mówców bez przypisanego głosu.

1. W ramce **Random NPC voices** (losowe głosy postaci NPC) włącz **Choose voices for random NPCs** (wybierz głosy dla losowych postaci NPC). Marinara zaznacza wtedy głosy, o których wie, że są męskie lub żeńskie.
2. Na listach **Voices for male NPCs** (głosy dla męskich postaci NPC) i **Voices for female NPCs** (głosy dla żeńskich postaci NPC) zaznacz wszystkie swoje głosy, których mogą używać postacie NPC. Jeśli głosy ElevenLabs się nie wczytają, wpisz tam identyfikator głosu i kliknij **Add voice ID** (dodaj ID głosu).

Każda lista zaczyna się od głosów, których płeć jest znana i pasuje do listy. Po nich są głosy o nieznanej płci, początkowo niezaznaczone. Często należą do nich twoje własne głosy, sklonowane i zaprojektowane. Taki głos możesz zaznaczyć na obu listach. Jeśli o żadnym głosie nie wiadomo, że pasuje do płci danej listy, ta lista pokazuje wszystkie głosy i początkowo wszystkie są zaznaczone.

Śledzona postać NPC bez własnego głosu dostaje stały wybór z pasującej listy i zachowuje go przez całą sesję. Postać NPC z przypisanym głosem zostaje przy tym głosie. Postacie NPC o niejasnej płci wybierają z obu list.

Aby samodzielnie wybrać głos jednej postaci NPC, użyj jej wiersza w panelu Adventure journal. Zobacz [Głosy postaci NPC](../game/party-and-npcs.md#npc-voices).

## Format dźwięku i prędkość

Ustawienie **Audio format** (format dźwięku) to **MP3** (wartość domyślna), **WAV** albo **PCM (converted to WAV for playback)** (konwertowany do WAV na potrzeby odtwarzania). Format WAV lub PCM przydaje się przy serwerach lokalnych, które nie potrafią tworzyć plików MP3. Ta kontrolka jest ukryta dla źródła ElevenLabs, które zawsze używa formatu MP3. Dla źródła xAI Voice jest widoczna, ale nic nie zmienia, bo xAI zawsze zwraca MP3. Jeśli model OpenRouter lub Mistral nie potrafi utworzyć dźwięku w wybranym formacie, Marinara prosi o format, który ten model obsługuje.

Zakres suwaka **Speed** (prędkość) zależy od źródła:

| Source | Zakres |
| --- | --- |
| OpenAI-compatible | od 0,25 do 4,0 normalnej prędkości |
| PocketTTS | od 0,25 do 4,0 przy zgodnych adapterach. Oficjalny serwer sam steruje prędkością. |
| ElevenLabs | od 0,7 do 1,2 normalnej prędkości. Modele Eleven v3 i v4 nie mają ustawienia prędkości, więc suwak jest wyłączony. |
| xAI Voice | od 0,7 do 1,5 normalnej prędkości |
| OpenRouter | zależy od modelu. Przy modelu bez ustawienia prędkości suwak nic nie zmienia. |
| Mistral | Mistral nie ma ustawienia prędkości, więc suwak nic nie zmienia. |

Zapisana prędkość spoza zakresu jest sprowadzana do najbliższej dozwolonej wartości. Dla źródła ElevenLabs są jeszcze dwie kontrolki: **Language** (język; wymusza język albo zostaje na **Auto detect**, czyli automatycznym wykrywaniu) i **Stability** (stabilność; od większej ekspresji do większej powtarzalności).

## Auto-play: automatyczne odtwarzanie

Każdy przełącznik **Auto-play** czyta jeden rodzaj nowej wiadomości zaraz po jej wygenerowaniu. Wszystkie wymagają modelu wybranego dla zadania **Voice**. Domyślnie są wyłączone.

- **Roleplay messages**: nowe odpowiedzi w trybie Roleplay.
- **Conversation messages**: nowe odpowiedzi w trybie Conversation.
- **Game narration**: nowa narracja i wiersze walki w trybie Game mode.
- **Progressive playback**: gdy odpowiedź ma kilka wierszy, odtwarza pierwszy od razu, bez czekania na całą odpowiedź.
- **Only read dialogues**: czyta wyłącznie kwestie ujęte w cudzysłów lub oznaczone jako mówione i pomija zwykłą narrację.

Automatyczne odtwarzanie uruchamia się raz, przy najnowszej odpowiedzi, w chwili jej zakończenia. Nie czyta ponownie starych wiadomości po ponownym otwarciu czatu ani przy przewijaniu.

W trybie Roleplay przygotowanie głosu zaczyna się zaraz po zapisaniu głównej odpowiedzi. Jeśli włączony agent przepisuje odpowiedź, na przykład Prose Guardian, Marinara czeka na ostateczny tekst.

### Sygnały dźwiękowe w trybie Roleplay

Gdy automatyczne odtwarzanie albo **Speak** czyta odpowiedź w trybie Roleplay, każdy dźwięk z **Sound cues** (sygnały dźwiękowe) odtwarza się w miejscu, w którym zapisała go postać, między dwiema wypowiadanymi kwestiami. Kwestia z dźwiękiem w środku jest czytana w dwóch częściach, a dźwięk rozbrzmiewa między nimi. Następna kwestia nie czeka, aż dźwięk się skończy.

- Jeśli dźwięk jest jeszcze generowany, czytanie czeka na niego najwyżej 20 sekund. Jeśli nie uda się wygenerować dźwięku, czytanie trwa dalej bez niego.
- Przy włączonym **Only read dialogues** dźwięk w narracji, której się nie czyta, odtwarza się przed następną wypowiadaną kwestią.
- W starszych odpowiedziach nie zapisywano miejsc odtwarzania dźwięków, więc **Speak** czyta te odpowiedzi bez dźwięków.

Gdy nic nie czyta odpowiedzi, każdy dźwięk odtwarza się, gdy tylko jest gotowy.

<a id="whispers-to-your-persona"></a>

### Szepty do twojej persony

Gdy automatyczne odtwarzanie albo **Speak** czyta odpowiedź w trybie Roleplay, [szept](../roleplay/commands.md#whispers-and-secrets) do twojej persony jest czytany w miejscu, w którym zapisała go postać, głosem postaci, która wysłała odpowiedź. Odpowiedź złożona tylko z szeptu do twojej persony też jest czytana.

- Głos dostaje wskazówkę, żeby szeptać. Efekt zależy od modelu głosu, a niektóre modele ignorują tę wskazówkę.
- Przy włączonym **Only read dialogues** szept bez cudzysłowu jest czytany w całości.
- **Roleplay speaker extractor** nie dostaje szeptu. Mimo to szept ma własny wiersz w **Voice script & takes** (tekst dla głosu i nagrania), gdzie możesz go edytować.
- Szept do postaci nigdy nie jest czytany na głos, nawet po wybraniu **Reveal a secret** (odkryj sekret).

### Filtry tekstu i wskazówki dotyczące emocji

Te filtry działają przy ręcznym i automatycznym odtwarzaniu, także dla narracji Game i rozpoznawania mówców w trybie Roleplay. Bloki kodu, emoji i naklejki są domyślnie pomijane. Pozostałe dwa filtry są początkowo wyłączone.

- **Skip text inside HTML and custom tags** (pomijaj tekst wewnątrz znaczników HTML i własnych znaczników): usuwa zawartość znaczników, na przykład ukryty blok `<simulation>...</simulation>`. Znaczniki mówców używane do wyboru głosów zostają.
- **Skip fenced code blocks** (pomijaj ogrodzone bloki kodu).
- **Skip text inside square brackets** (pomijaj tekst w nawiasach kwadratowych).
- **Skip emojis and stickers** (pomijaj emoji i naklejki): pomija emoji, kody skrótu emoji, takie jak `:wave:`, oraz naklejki. Wiadomość złożona wyłącznie z emoji lub naklejek nie jest odczytywana.

Włącz **Roleplay speaker extractor**, aby zobaczyć opcję **Enable emotion indicators** (włącz oznaczenia emocji). Dodaje ona wskazówki dotyczące głosu bez zmiany słów kwestii. Gdy oznaczenia emocji są włączone, tekst w nawiasach kwadratowych trafia do usługi syntezy mowy nawet przy włączonej opcji **Skip text inside square brackets**. Dotyczy to także notatek. Aby notatki w nawiasach nie były odczytywane, wyłącz oznaczenia emocji i zostaw pomijanie włączone. Wskazówki takie jak `[Low, steady voice, restrained urgency]` pozostają w całości, gdy długa kwestia jest dzielona. Znane oznaczenia mówców i scen nadal są usuwane. O tym, jak wykorzystać daną wskazówkę, decyduje model mowy. Gdy zadanie **Voice** ma wybrany model, a **Game narration** i oznaczenia emocji są włączone, wskazówki mogą też trafiać do dialogów w scenach, w drużynie i podczas walki w trybie Game mode.

## Odczytanie pojedynczej wiadomości

Gdy zadanie **Voice** ma wybrany model, w menu **More actions** każdej wiadomości postaci lub narratora pojawia się przycisk **Speak** (ikona głośnika).

- Kliknij **Speak**, żeby odczytać wiadomość. W czasie pobierania dźwięku przycisk pokazuje stan wczytywania.
- Gdy opcja **Roleplay speaker extractor** jest włączona, **Speak** przy odpowiedzi w trybie Roleplay najpierw ustala przez rozpoznawanie mówców, kto wypowiada każdą kwestię, chyba że zrobiło to już automatyczne odtwarzanie. To jedno dodatkowe żądanie, a w czasie oczekiwania przycisk pokazuje stan wczytywania.
- Kliknij go ponownie w trakcie odtwarzania, żeby przerwać. Podpowiedź brzmi wtedy **Stop speaking**.
- Wiadomość bez tekstu do odczytania, na przykład sam obrazek albo same emoji i naklejki przy włączonej opcji **Skip emojis and stickers**, pokazuje **No dialogue to speak** i pozostaje nieaktywna. Gdy opcja **Roleplay speaker extractor** jest włączona, przycisk **Speak** przy odpowiedzi w trybie Roleplay złożonej tylko z emoji lub naklejek pozostaje aktywny, ale niczego nie odczytuje.

W trybie Roleplay **Voice controls** (sterowanie głosem, ikona słuchawek) w menu **More actions** ma więcej przycisków. W trakcie odczytywania wiadomości pokazuje **Pause speaking**, **Resume speaking** i **Restart speaking**. Jest tam też suwak **Line volume** w zakresie od 0 do 100 procent (domyślnie 50), niezależny od miksera w trybie Game mode i od głośności rozmowy w trybie Conversation.

Jeśli to nie zadziałało, zobacz [Rozwiązywanie problemów](#troubleshooting).

## Zapisane nagrania

Marinara zapisuje wygenerowany dźwięk w przeglądarce, żeby nie tworzyć tej samej kwestii dwa razy. Sekcja **Cached clips** (nagrania w pamięci podręcznej) w oknie **Voice settings** pokazuje na bieżąco ich liczbę i łączny rozmiar. Kliknij **Export cached TTS clips** (ikona pobierania), żeby zapisać wszystkie zachowane nagrania jako osobne pliki dźwiękowe. Pamięć podręczna sama usuwa najstarsze nagrania. W trybie Roleplay **Clear cached voice** (wyczyść zapisany głos) w **Voice controls** wiadomości usuwa nagrania tej wiadomości. Żaden przycisk nie czyści całej pamięci podręcznej. Żeby ją opróżnić, wyczyść dane przeglądarki.

## TTS w poszczególnych trybach czatu

- Tryb **Roleplay** korzysta z przełącznika **Roleplay messages** i z przycisków **Speak**. Zobacz [Tryb Roleplay: pierwsze kroki](../roleplay/getting-started.md).
- Tryb **Conversation** korzysta z przełącznika **Conversation messages** i z przycisku **Speak**, bez **Voice controls**. Rozmowy audio opisuje przewodnik [Rozmowy audio i wideo w trybie Conversation](../conversation/calls.md).
- Tryb **Game mode** korzysta z przełącznika **Game narration**. Jego mikser ma kanał **TTS** obok kanałów **Master**, **Music**, **Sound effects** i **Ambient**. Ten kanał ustawia głośność mówionego dźwięku w grze i startuje na 100 procent. Zobacz [Kontrolki gry](../game/getting-started.md#the-games-controls).

### Phonetic name (wymowa w rozmowach)

Jeśli głos przekręca nazwę postaci albo persony, uzupełnij pole **Phonetic name** (nazwa fonetyczna) i wpisz, jak nazwa ma brzmieć. W oknie **Character editor** pole to jest w sekcji **Voice**. W oknie **Persona editor** znajduje się przy polach z podstawowymi informacjami. Nazwa fonetyczna jest wymawiana wyłącznie podczas rozmów audio i wideo w trybie Conversation oraz w **Preview** w sekcji **Voice**. Przycisk **Speak**, automatyczne odtwarzanie i narracja w trybie Game mode pomijają nazwę fonetyczną.

<a id="troubleshooting"></a>
## Rozwiązywanie problemów

- **Nic nie jest odczytywane**: sprawdź, czy **Voice** w zakładce **Jobs** nie jest pod **Off**. Potem sprawdź odpowiedni przełącznik **Auto-play** lub użyj **Speak** pod wiadomością.
- Jeśli wiersz pokazuje **The voice account is missing**, wybierz inny model głosu. Zobacz [Korzystanie z modelu głosowego z konta](#use-a-voice-model-from-an-account).
- Sprawdź, czy w wierszu **Voice** jest wybrany model i czy klucz jest poprawny, a potem kliknij **Refresh voices from provider**. Oficjalny serwer PocketTTS korzysta z wbudowanej listy aplikacji Marinara Engine. W przypadku zgodnego adaptera PocketTTS sprawdź, czy `<Address>/v1/voices` odpowiada. W przypadku źródła ElevenLabs możesz zamiast tego wpisać identyfikator głosu. Zobacz [Jeden głos dla wszystkich](#one-voice-for-all).
- **ElevenLabs nie mówi**: wybierz prawdziwy głos, a nie tekst zastępczy "Select an ElevenLabs voice". Sprawdź, czy w polu **Model** jest model mowy, a nie model projektowania głosu z `ttv` w identyfikatorze.
- **Błąd mówi, że głos ElevenLabs nie jest już dostępny albo jego identyfikator jest nieprawidłowy**: ElevenLabs nie ma takiego głosu. Wybierz inny głos albo sprawdź wpisany identyfikator.
- **Kwestia urywa się z komunikatem "No audio after 60 s"**: serwer głosu potrzebuje więcej czasu. Zwiększ **Request timeout (seconds)** w miejscu wskazanym w komunikacie. Zobacz [Limit czasu żądania](#request-timeout).
- **Własny serwer pod adresem lokalnym jest blokowany**: włącz `TTS_LOCAL_URLS_ENABLED` w pliku `.env`. Dzięki temu Marinara sięgnie po adres lokalny lub prywatny w przypadku serwerów w stylu ElevenLabs. Źródło PocketTTS i serwery zgodne z OpenAI, takie jak **Own speech server**, tego nie potrzebują. Zobacz [Konfiguracja serwera](../CONFIGURATION.md).
- **Szybki test**: kliknij **Preview** w oknie **Voice settings**, żeby usłyszeć krótką próbkę z bieżącymi ustawieniami.

<a id="reference-music-sound-effects-and-gacha-forge"></a>
<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

## Muzyka i efekty dźwiękowe

Generowanie muzyki i efektów dźwiękowych korzysta z osobnego konta **Music & sound effects** (muzyka i efekty dźwiękowe), a nie z zadania **Voice**. Konfigurację takiego konta, w tym własnego zgodnego serwera audio, opisuje sekcja [Generowanie muzyki i efektów dźwiękowych](music.md#generate-music-and-sound-effects).

<a id="gacha-forge-dialogue-and-audio"></a>
### Dialogi i dźwięk w pakiecie Gacha Forge

Gacha Forge używa konta wybranego dla zadania **Voice** i jego przypisań głosów do postaci.

- Włącz **Read character dialogue** (czytanie dialogów postaci), żeby odczytywać dialogi zaimportowanych postaci z przypisanym głosem. Ta opcja jest w kroku **Lore** (wiedza o świecie) podczas tworzenia nowego świata albo we własnych ustawieniach świata pakietu Gacha Forge dla istniejącego świata. Wygenerowane jednostki bez identyfikatora postaci w aplikacji Marinara Engine, postacie NPC oraz postacie bez głosu pozostają nieme, chyba że włączysz też **Voice other characters** (głos dla innych postaci, domyślnie wyłączone) obok tej opcji w ustawieniach świata. Korzysta ona z głosów opisanych w sekcji [Losowe głosy postaci NPC](#random-npc-voices). Narracja i myśli zawsze pozostają nieme. Gacha Forge nigdy nie przypisuje jednostce głosu innej postaci tylko dlatego, że ich nazwy są takie same.
- Wybranego konta Audio można używać, gdy zadanie **Voice** nie ma ustawienia **Off**.
- Wbudowana muzyka i efekty dźwiękowe Game nie wymagają konta do generowania. Żeby tworzyć nowe utwory, włącz **Generate music and sound effects** (generowanie muzyki i efektów dźwiękowych) w pakiecie Gacha Forge i wybierz konto Music & sound effects w polu **Audio connection** (połączenie audio). To pole pojawia się po włączeniu generowania. Utwory ekranu głównego, walki, bossów, scen fabularnych i historii postaci są generowane przy pierwszej potrzebie, a potem używane ponownie. Te żądania korzystają z twojego konta w usłudze. Zobacz [Generowanie muzyki i efektów dźwiękowych](music.md#generate-music-and-sound-effects).
- Przycisk wyciszenia w prawym górnym rogu wycisza jednocześnie muzykę, dialogi i efekty dźwiękowe. Ustawienia wizualne pakietu Gacha Forge mają osobne regulatory głośności tych trzech kanałów, w tym głośność zerową, oraz pauzę automatycznego odtwarzania (domyślnie **3 sekundy**, po zakończeniu odsłaniania tekstu i ewentualnej wypowiadanej kwestii). Wybory nadal czekają na gracza. Opuszczenie sceny anuluje wypowiadany dialog. Opuszczenie świata zatrzymuje jego dźwięk.

## Powiązane przewodniki

- [Rozmowy audio i wideo w trybie Conversation](../conversation/calls.md)
- [Synchronizacja ust z syntezą mowy](../agents/avatars.md#lip-sync-with-text-to-speech) dla awatarów 2D i 3D
- [Tryb Roleplay: pierwsze kroki](../roleplay/getting-started.md)
- [Game mode: pierwsze kroki](../game/getting-started.md)
- [Obsługiwani dostawcy AI](../connections/providers-reference.md)
- [Tworzenie i edycja postaci](../characters/creating-and-editing-characters.md)
- [Konfiguracja serwera](../CONFIGURATION.md)
