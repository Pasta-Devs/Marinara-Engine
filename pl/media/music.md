# Music DJ: Spotify, YouTube i muzyka lokalna

**Music DJ** odtwarza muzykę w tle dopasowaną do twojej sceny. Z tego przewodnika dowiesz się, jak podłączyć Spotify, YouTube albo własne pliki dźwiękowe, jak korzystać z odtwarzacza muzyki i jak używać muzyki w trybach Game mode i Conversation.

Music DJ odtwarza utwory, które już istnieją. Żeby Marinara komponowała nową muzykę i efekty dźwiękowe, zobacz [Generowanie muzyki i efektów dźwiękowych](#generate-music-and-sound-effects).

## Czym jest Music DJ

**Music DJ** to opcjonalny agent do pobrania. Agent to pomocnik, który działa w tle czatu. Po każdej odpowiedzi Music DJ może odczytać nastrój sceny i odtworzyć pasującą muzykę.

Zanim zaczniesz: otwórz **Agents** (Agenci), wybierz **Agent organizer** (organizowanie agentów) i zainstaluj agenta **Music DJ**. Po instalacji jest wyłączony. Włącz go dla czatu tak samo jak każdego innego agenta. Działa w czatach Roleplay, w trybie Game mode przez osobny przełącznik ([Music DJ w trybie Game mode](#music-dj-in-game-mode)) oraz w trybie Conversation przez komendę **Music** ([Komenda Music w trybie Conversation](#the-conversation-music-command)).

Odtwarza muzykę z trzech źródeł. Opcjonalny agent **Procedural Music** dodaje czwarte, **Procedural**, które komponuje własną muzykę.

| Źródło | Potrzebne konto | Koszt | Najlepsze do |
| --- | --- | --- | --- |
| **Spotify** | Własne konto Spotify oraz Spotify Premium do odtwarzania | Konfiguracja za darmo, odtwarzanie w ramach Premium | Prawdziwe, konkretne utwory na twoich urządzeniach |
| **YouTube** | Darmowy klucz API Google | Bezpłatnie | Odtwarzanie bez logowania i bez Premium |
| **Custom** | Żadne | Bezpłatnie | Własne pliki dźwiękowe |

Aktywne źródło widać jako mały odtwarzacz **Music player** (odtwarzacz muzyki) przypięty do górnego paska. Na telefonach i w wąskich oknach zmienia się w mały, pływający, okrągły widget, który da się przeciągać.

Agenta Music DJ konfiguruje się w jednym wspólnym miejscu. Otwórz prawy panel **Agents**, a potem **Music DJ**. Możesz też kliknąć ikonę koła zębatego na mini odtwarzaczu (podpowiedź **Music DJ setup**).

### Wybór źródła muzyki

W edytorze **Music DJ** pole **Music player** ma po jednym przycisku dla każdego źródła: **Spotify**, **YouTube** i **Custom**. Wiersz pod nimi pokazuje, który odtwarzacz jest aktywny, na przykład "Visible player: Spotify. Saved provider: Spotify." Ten wybór obowiązuje w całej aplikacji i nie zapisuje się osobno dla każdego czatu. Folder, z którego tryb **Custom** odtwarza muzykę, może być inny dla każdego czatu lub postaci: zobacz [Osobny folder dla czatu lub postaci](#use-a-different-folder-for-a-chat-or-character).

## Konfiguracja Spotify

Spotify korzysta z twojej własnej, darmowej aplikacji deweloperskiej Spotify. Wklejasz tylko **Spotify Client ID**. Sekret klienta nie jest potrzebny.

1. W edytorze **Music DJ** znajdź **Spotify connection**.
2. Otwórz **Spotify Developer Dashboard** z linku podanego w aplikacji.
3. Utwórz nową aplikację i wybierz "Web API".
4. W polu Redirect URIs tej aplikacji dodaj dokładny adres przekierowania, który Marinara pokazuje w kroku 3 okna konfiguracji w aplikacji. Adres przekierowania to adres, na który Spotify odsyła cię po zalogowaniu.
5. Skopiuj **Client ID** i wklej go w pole **Spotify Client ID**.
6. Zapisz agenta, a potem kliknij **Connect Spotify account**.

Otwiera się okno logowania i zgód Spotify. Po zatwierdzeniu pokazuje krótką stronę z informacją o powodzeniu i się zamyka. Marinara pokazuje zielony kafelek **Connected to Spotify**. **Disconnect** usuwa zapisane połączenie.

> **Uwaga:** Odtwarzanie, pauza, przewijanie i głośność wymagają Spotify Premium (płatnego planu). Darmowe konto można podłączyć. Tokeny odświeżają się automatycznie.

Jeśli to nie zadziałało: na innym komputerze okno logowania może się nie wczytać (zobacz niżej). W przeciwnym razie sprawdź, czy adres przekierowania zgadza się co do znaku.

### Urządzenia Spotify

Spotify odtwarza muzykę przez urządzenie, na przykład telefon, aplikację Spotify na komputerze albo odtwarzacz w aplikacji.

- Na komputerze kliknij ikonę laptopa na mini odtwarzaczu (**Enable Marinara player** albo **Use Marinara player**), żeby zamienić zakładkę przeglądarki w urządzenie Spotify o nazwie "Marinara Engine". Odtwarzanie w zakładce wymaga Premium.
- Na telefonie odtwarzacz woli urządzenie Spotify samego telefonu, więc muzyka gra na telefonie, a nie w zakładce działającej w tle.
- Jeśli urządzenie nie pozwala na zdalną zmianę głośności, zamiast suwaka pojawia się **Use device volume**. Użyj przycisków głośności samego urządzenia.

### Spotify na innym komputerze

Spotify przyjmuje wyłącznie bezpieczne adresy przekierowania `https://` albo adres pętli zwrotnej `http://127.0.0.1` (ten sam komputer). Jeśli Marinara działa na innym komputerze po zwykłym `http`, okno logowania może się nie wczytać. Są dwa rozwiązania:

- W trakcie łączenia rozwiń "Browser couldn't reach the callback?" pod **Connect Spotify account**. Skopiuj pełny adres z okna, które się nie wczytało, wklej go w pole i kliknij **Complete connection**.
- Możesz też ustawić stały adres przekierowania jako zmienną środowiskową (ustawienie serwera odczytywane przy starcie):

```text
SPOTIFY_REDIRECT_URI=https://your-address/api/spotify/callback
```

Zobacz [Konfiguracja serwera](../CONFIGURATION.md).

### Wybór miejsca, z którego Spotify bierze utwory (Roleplay)

Gdy Music DJ działa w czacie Roleplay, jego karta ma listę **Spotify source** (źródło Spotify).

- **Liked Songs**: wybiera najpierw spośród zapisanych utworów.
- **Playlist**: trzyma się jednej playlisty, wybranej na liście **Playlist**.
- **Artist**: szuka wokół jednego wykonawcy, wpisanego w polu **Artist**.
- **Any Spotify**: pozwala agentowi korzystać z wyszukiwarki Spotify, gdy wyszukiwanie pasuje do sceny.

<a id="set-up-youtube"></a>

## Konfiguracja YouTube

Tryb YouTube wymaga darmowego klucza YouTube Data API. Klucz API to tajny kod, dzięki któremu Marinara korzysta z usługi w twoim imieniu. Logowanie do YouTube ani Premium nie są potrzebne.

1. W edytorze **Music DJ** znajdź **YouTube connection**.
2. Otwórz **Google Cloud Console** z linku w aplikacji i utwórz albo wybierz projekt.
3. Włącz **YouTube Data API v3**.
4. Przejdź do Credentials, potem Create credentials, potem API key.
5. Wklej klucz w pole **YouTube Data API key**.
6. Kliknij **Save key**. Przycisk zmienia wtedy nazwę na **Update key** i pojawia się zielony kafelek "API key configured". **Remove** usuwa klucz.

Zostaw klucz bez ograniczeń albo ogranicz go wyłącznie po API do YouTube Data API v3. Nie ograniczaj go po nagłówku HTTP referrer. Wyszukiwanie działa na serwerze, więc takie ograniczenie by je zablokowało. Według aplikacji darmowy limit (około 100 wyszukiwań dziennie) w zupełności wystarcza dla osobistego agenta DJ. Ta liczba pochodzi z tekstu aplikacji i może się zmienić. Klucz zostaje na serwerze, zaszyfrowany.

## Własne pliki muzyczne

Tryb Custom odtwarza pliki dźwiękowe z komputera, na którym działa aplikacja Marinara Engine. Obsługiwane typy to `.mp3`, `.ogg`, `.wav`, `.flac`, `.m4a`, `.aac` i `.webm`.

W edytorze **Music DJ** znajdź **Custom music library** (własna biblioteka muzyki). Ma jeden przełącznik: **Use game assets music folder** (użycie folderu muzyki z Game assets).

- **Włączony**: tryb Custom czyta dźwięki wgrane do Game assets, biblioteki zasobów aplikacji Marinara Engine dla trybu Game mode. Folder wybierz w polu **Game assets music folder**. Wpisz `music`, żeby objąć całą bibliotekę, albo podfolder, na przykład `music/combat`. **Open folder** otwiera ten folder na komputerze z serwerem.
- **Wyłączony**: tryb Custom czyta folder na urządzeniu z serwerem. Kliknij **Select folder**, żeby otworzyć okno wyboru folderu na komputerze z serwerem, albo wklej ścieżkę w pole **Default music folder on this device** (domyślny folder muzyki na tym urządzeniu). Z tego domyślnego folderu korzysta każdy czat, który nie ma własnego.

Odtwarzanie z folderu spoza Game assets wymaga lokalnego dostępu na serwerze. Zapisanie ręcznie wpisanej ścieżki folderu wymaga takiego samego dostępu jak okno wyboru folderu. Z innego urządzenia bez logowania lub sekretu administratora obie te rzeczy mogą być zablokowane. Zobacz [Dostęp zdalny: logowanie i lista dozwolonych adresów IP](../REMOTE_ACCESS.md).

<a id="use-a-different-folder-for-a-chat-or-character"></a>

### Osobny folder dla czatu lub postaci

Czat albo postać może mieć własny folder muzyki, więc każda historia ma własną ścieżkę dźwiękową. Folder postaci obowiązuje w każdym czacie, w którym ta postać jest jedyną postacią.

1. Otwórz czat i jego **Chat settings** (ustawienia czatu).
2. W ustawieniach **Music DJ**, przy wybranym odtwarzaczu **Custom**, otwórz **Apply to** (zastosowanie do) i wybierz, gdzie zapisać folder.
3. Kliknij **Choose folder** (wybór folderu) albo wklej ścieżkę w pole **Music folder on this device** (folder muzyki na tym urządzeniu).

| Apply to | Które czaty używają folderu |
| --- | --- |
| **This chat** (ten czat) | Tylko ten czat. Gałąź zaczyna z tym samym folderem i może go zmienić. |
| Imię postaci | Każdy czat, w którym ta postać jest jedyną postacią. Widoczne tylko w czacie z jedną postacią. |
| **All chats (default)** (wszystkie czaty, domyślnie) | Każdy czat bez własnego folderu. To domyślny folder z edytora **Music DJ**. |

Music DJ używa pierwszego folderu, jaki znajdzie: folderu tego czatu, potem folderu postaci, a na końcu domyślnego. Czat grupowy nigdy nie używa folderu postaci. Music DJ odtwarza z folderu czatu lub postaci nawet wtedy, gdy domyślnym źródłem jest Game assets.

Gdy czat odtwarza muzykę z Game assets (nie ma własnego folderu na tym urządzeniu), opcja **This chat** pokazuje też pole **Game assets music folder** (folder muzyki z Game assets). Wpisz podfolder Game assets, na przykład `music/combat`, żeby odtwarzać ten podfolder tylko w tym czacie. Zostaw pole puste, żeby używać folderu domyślnego.

**In use:** (w użyciu) pokazuje folder, z którego ten czat odtwarza muzykę, i skąd ten folder pochodzi: **This chat**, **From** (od) razem z imieniem postaci albo **Default** (domyślny).

- **Use default** (użycie domyślnego folderu) usuwa folder tego czatu. Czat odtwarza wtedy muzykę z folderu postaci albo z domyślnego.
- **Unlink from** (odłączenie od) razem z imieniem postaci usuwa folder postaci ze wszystkich czatów.

Ten sam wybór **Apply to** pojawia się przy dodawaniu agenta Music DJ do czatu. Eksporty czatów, profile ustawień i pliki **Export profile** (eksport profilu) pomijają własny folder czatu. Eksporty agentów pomijają folder domyślny i foldery postaci. Każda ścieżka wskazuje pliki na tym serwerze, więc na innym serwerze ścieżka by nie zadziałała.

## Korzystanie z odtwarzacza muzyki

**Music player** to kafelek na górnym pasku na komputerze i przeciągany widget na telefonie. Żeby go pokazać lub ukryć, otwórz **Settings → General → App behavior** (ustawienia, ogólne, zachowanie aplikacji) i przestaw przełącznik **Music player**. Domyślnie jest włączony. Dopóki nie zainstalujesz agenta Music DJ lub Procedural Music, przełącznik pozostaje wyłączony, a odtwarzacz jest ukryty.

W świeżym profilu źródłem jest na początku **YouTube**. Zmienisz je okrągłym przełącznikiem źródła na odtwarzaczu (podpowiedź "Switch to ... player"), przyciskami **Music player** w edytorze albo w ustawieniach **Music DJ** w czacie.

Odtwarzacz pokazuje okładkę lub miniaturę utworu, tytuł oraz wykonawcę albo kanał. Kontrolki zależą od źródła.

- **Spotify**: losowa kolejność, **Previous**, odtwarzanie lub pauza, **Next**, powtarzanie, głośność z wyciszeniem, **DJ**, przycisk laptopa **Marinara player** i koło zębate **Music DJ setup**. Gdy Spotify nie jest podłączone, odtwarzacz pokazuje napis "Spotify not connected". Kliknij koło zębate, żeby je podłączyć.
- **YouTube**: odtwarzanie lub pauza, strzałka otwierająca mały panel wideo 16:9, **Stop** oraz głośność z wyciszeniem.
- **Custom**: odtwarzanie lub pauza, **Stop** i głośność z wyciszeniem.

Gdy Marinara działa w aplikacji na Androida albo na iPhone'a na samym urządzeniu, YouTube gra tylko wtedy, gdy widzisz jego odtwarzacz. Odtwarzacz otwiera się pod górnym paskiem razem z pierwszym utworem. Wstrzymuje się, gdy coś go zasłoni, gdy opuścisz aplikację albo gdy klikniesz **Pause and hide video** (wstrzymanie i ukrycie wideo), i gra dalej, gdy znowu go widzisz. Odtwarzacz w aplikacji na iPhone'a nie ma regulacji głośności, bo iOS nie pozwala aplikacji zmieniać głośności YouTube. Użyj przycisków głośności na swoim iPhonie lub iPadzie.

## DJ Mari: playlisty układane przez AI

Przycisk **DJ** na mini odtwarzaczu Spotify ("DJ Mari composes a playlist for you!") układa tematyczną playlistę. DJ Mari prosi podłączony model AI, żeby ułożył ją na podstawie twojej persony, najczęściej używanej postaci i ostatnich czatów ze wszystkich rozmów. Dopasowane utwory dodaje do nowej playlisty Spotify o nazwie "DJ Mari" z dzisiejszą datą i zaczyna ją odtwarzać.

DJ Mari potrzebuje dwóch rzeczy.

- Modelu przypisanego do agenta **Music DJ**. Bez niego pojawia się komunikat "Configure a model connection on the Music DJ agent before using DJ Mari." Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).
- Co najmniej 25 dopasowanych utworów Spotify. DJ Mari wybiera ich najwyżej 50. Przy mniej niż 25 dopasowaniach DJ Mari prosi o dodanie kolejnych Liked Songs i ponowną próbę.

Po udanym ułożeniu playlisty pojawia się komunikat "DJ Mari playlist is ready" z przyciskiem **Open playlist** (otwarcie playlisty).

<a id="music-dj-in-game-mode"></a>

## Music DJ w trybie Game mode

Tryb Game mode ma własną muzykę w tle z Game assets. Żeby zamiast niej korzystać z agenta Music DJ, włącz przełącznik **Music DJ** w konfiguracji gry ("Use the Music DJ for this game instead of local music assets"). Domyślnie jest wyłączony. Konfiguracja gry pyta tylko o **Music source** (źródło muzyki) dla Spotify. Te same opcje **Spotify**, **YouTube** i **Custom** oraz te same pola co w trybie Roleplay są w **Chat settings** gry, na karcie **Music DJ**.

Przy Spotify serwer po każdej scenie buduje z wybranego źródła krótką listę prawdziwych utworów kandydujących, a AI wybiera jeden utwór z tej listy. Dzięki temu AI nie wymyśla utworu. Tryb Game mode odtwarza jeden zapętlony utwór naraz. Żeby dostać nowy wybór dla bieżącej sceny, otwórz **Game controls** (sterowanie grą) i wybierz **Retry Music DJ** (ponowny wybór muzyki). Zobacz [Kontrolki gry](../game/getting-started.md#the-games-controls).

<a id="the-conversation-music-command"></a>

## Komenda Music w trybie Conversation

W trybie Conversation nie da się dodać agenta Music DJ. Zamiast tego postacie odtwarzają utwory komendą **Music**.

1. Otwórz sekcję **Commands** (komendy) czatu i włącz główny przełącznik **Commands**.
2. Włącz **Music** ("Let characters play songs through the active music player").

Postać może wtedy podać nazwę utworu dla Spotify albo opisać utwór dla YouTube, a Marinara odtworzy go przez aktywne źródło. Agent Music DJ musi być zainstalowany, ale żaden czat nie musi go mieć włączonego. Komenda wymaga tylko podłączonego Spotify albo zapisanego klucza YouTube. Jeśli Spotify nie jest podłączone albo nie ma uprawnień do odtwarzania, komenda z utworem Spotify nic nie robi i nie pokazuje błędu.

<a id="generate-music-and-sound-effects"></a>

## Generowanie muzyki i efektów dźwiękowych

Marinara potrafi też komponować nową muzykę instrumentalną i efekty dźwiękowe, bez agenta Music DJ. Tryb Game mode i pakiet Gacha Forge tworzą jedno i drugie, a **Sound cues** (sygnały dźwiękowe) w trybie Roleplay tworzą efekty dźwiękowe. Potrzebne jest do tego konto **Music & sound effects** (muzyka i efekty dźwiękowe) w usłudze ElevenLabs, SunoAPI albo na twoim własnym zgodnym serwerze. Żeby je dodać, otwórz **Connections → Add account** (połączenia, dodanie konta) i kliknij **Music**. Zobacz [Dodawanie konta muzyki i efektów dźwiękowych](../connections/connecting-to-a-provider.md#adding-a-music--sound-effects-account) i [Generowane efekty dźwiękowe i muzyka](../game/game-assets.md#generated-sound-effects-and-music).

<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

### Muzyka i efekty dźwiękowe gry na zgodnym serwerze audio

1. W **Połączenia → Dodaj konto** kliknij **Muzyka**, a potem **Własny serwer muzyki**. Wpisz **Adres serwera** i klucz, a potem kliknij **Połącz**. Otwiera się edytor modelu konta. Żeby zamiast tego zmienić istniejące konto **Muzyka i efekty dźwiękowe**, otwórz je przez **Edytuj model** i wybierz **Własny zgodny serwer**.
2. Sprawdź adres i klucz, a potem wpisz model serwera muzyki lub efektów dźwiękowych.
3. Ustaw **Format API generowania** i wpisz ścieżki endpointów udostępnianych przez serwer. Pusta ścieżka pozostawia daną funkcję niedostępną.
4. Włącz **Generowanie muzyki**, **Generowanie efektów dźwiękowych** lub obie opcje.
5. Wybierz to konto podczas konfiguracji gry albo w jej ustawieniach dźwięku. Konto mowy wybierz osobno w ustawieniach głosu zadania **Głos** (zobacz [Konfiguracja syntezy mowy (TTS)](tts-setup.md)).

Ścieżki endpointów są dodawane do adresu bazowego konta. Dla `http://localhost:8002/v1` użyj `chat/completions`, żeby dotrzeć do `/v1/chat/completions`. Lokalne endpointy HTTP wymagają `TTS_LOCAL_URLS_ENABLED=true` w `.env`.

Obsługiwane są dwa formaty API:

- **Prompt JSON → dźwięk MP3** wysyła `{ "model": "your-model", "prompt": "the requested sound", "duration": 5, "response_format": "mp3" }` i oczekuje bajtów MP3. Muzyka w grze używa czasu trwania ścieżki dla danego kontekstu (domyślnie 120 sekund). Efekty dźwiękowe żądają 5 sekund. W przypadku NanoGPT użyj adresu `https://api.nano-gpt.com/api/v1` i ścieżki endpointu `audio/speech`. NanoGPT dostaje prompt w tym polu, które odczytuje, i nie ma pola na długość, więc o długości utworu decyduje model, na przykład `google/lyria-4`.
- **Chat Completions → dźwięk w odpowiedzi (zgodność z ACE-Step)** wysyła `model`, jeden wpis użytkownika w `messages`, `stream: false` oraz `audio_config` z `duration`, `instrumental: true` i `format: "mp3"`. Przyjmuje MP3 zawarte w `choices[0].message.audio`: albo tablicę adresów audio ACE-Step z adresem danych base64, albo obiekt z polem `data` w base64. Zobacz [kontrakt API zgodnego z ACE-Step](https://github.com/ace-step/ACE-Step-1.5/blob/main/docs/en/Openrouter_API_DOC.md). Zdalne adresy wyników i asynchroniczne API zadań nie są obsługiwane.

Włącz tylko funkcje zaimplementowane przez twój serwer. Sam endpoint mowy zgodny z OpenAI nie oznacza obsługi muzyki ani efektów dźwiękowych. Usługa taka jak Infermatic musi udostępniać jeden z tych formatów albo dostarczać adapter. Do natywnego generowania ElevenLabs lub SunoAPI użyj tego źródła w sekcji **Muzyka i efekty dźwiękowe**. Zobacz [przegląd kont](../connections/providers-reference.md#music--sound-effects).

Muzyka dopasowana do kontekstu powstaje raz na obszar lub poziom spotkania i jest wykorzystywana ponownie. Powtarzane efekty dźwiękowe korzystają z pamięci podręcznej audio. Po błędzie generowania audio z pamięci podręcznej pozostaje dostępne i możesz spróbować ponownie.

## Rozwiązywanie problemów

- **Brakuje mini odtwarzacza**: włącz **Music player** w **Settings → General → App behavior**.
- **Spotify nic nie odtwarza**: odtwarzanie wymaga Spotify Premium i aktywnego urządzenia Spotify. Otwórz desktopową aplikację Spotify na jakimś urządzeniu albo kliknij **Enable Marinara player** na komputerze.
- **Okno logowania Spotify nie działa na innym komputerze**: skorzystaj z pola wklejania "Browser couldn't reach the callback?" albo ustaw `SPOTIFY_REDIRECT_URI` na serwerze.
- **Wyszukiwanie w YouTube zawodzi**: sprawdź, czy **YouTube Data API v3** jest włączone dla twojego projektu i czy klucz nie jest ograniczony po nagłówku HTTP referrer. Po wyczerpaniu dziennego limitu spróbuj następnego dnia albo użyj innego klucza.
- **Przy dostępie zdalnym muzyka własna nie gra z folderu na urządzeniu albo wpisana ścieżka folderu się nie zapisuje**: oba przypadki wymagają lokalnego dostępu na serwerze. Zobacz [Dostęp zdalny: logowanie i lista dozwolonych adresów IP](../REMOTE_ACCESS.md).
- **Czat odtwarza muzykę z niewłaściwego folderu**: sprawdź **In use:** w ustawieniach **Music DJ** czatu. Folder **This chat** zastępuje folder postaci, więc kliknij **Use default**, żeby znów korzystać z folderu postaci.
- **Komenda z utworem od postaci nic nie robi w trybie Conversation**: podłącz Spotify albo zapisz klucz YouTube i sprawdź, czy przełączniki **Commands** i **Music** są włączone.

## Powiązane przewodniki

- [Agenci do pobrania: przegląd pakietów](../agents/built-in-agents.md)
- [Agenci: pomocnicy AI w czatach](../agents/agents-overview.md)
- [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md)
- [Zasoby gry: muzyka, dźwięki, sprite'y i tła](../game/game-assets.md)
- [Tryb Conversation: pierwsze kroki](../conversation/getting-started.md)
