# Generowanie wideo sceny

Wideo sceny to krótki klip MP4 przedstawiający scenę. Może animować obraz z galerii (Gallery), który staje się pierwszą klatką, a AI dodaje ruch. W trybie Roleplay może też powstać wyłącznie na podstawie fabuły. Z tego przewodnika dowiesz się, jak skonfigurować usługę wideo, tworzyć klipy z galerii i w trybie Game mode oraz zmieniać ustawienia wideo.

Wideo sceny działa w czatach w trybie Roleplay i Game mode. Czaty w trybie Conversation wysyłają zamiast tego wiadomości wideo. Zobacz [Wiadomości wideo](../conversation/selfies.md#video-messages).

Tryb Game mode i przycisk **Animate illustration** (animowanie ilustracji) zawsze zaczynają od obrazu, więc najpierw go wygeneruj lub wgraj. W trybie Roleplay komenda `/video` i przycisk **Video** (wideo) w galerii korzystają z ustawienia **First frame** (pierwsza klatka) agenta Illustrator. Bez wybranej pierwszej klatki nie potrzebują żadnego obrazu.

Wideo sceny wymaga modelu wideo, a nie modelu obrazów. Gotowe klipy zapisują się razem z czatem i pokazują się w galerii, gdzie można je przypiąć, pobrać lub obejrzeć.

## Konfiguracja usługi wideo

1. Kliknij **Connections** (Połączenia) na górnym pasku, a potem **Add** (dodaj). Otwiera się okno **Add account** (dodanie konta).
2. Kliknij **Video** wśród etykiet typów i wybierz usługę. Usługi są wymienione niżej.
3. Wklej klucz API dla usługi w chmurze. Lokalne ComfyUI go nie potrzebuje. SwarmUI potrzebuje Swarm Auth token (token uwierzytelniający SwarmUI) tylko wtedy, gdy twój serwer wymaga konta.
4. Kliknij **Connect** (połącz). W części **Found in … — use it for:** (znaleziono, użyj do) zaznacz **Video**. Jeśli wiersz ma puste pole, wpisz identyfikator modelu. Kliknij **Done** (gotowe). NanoGPT nie ma modelu domyślnego, więc wybierz model z jego listy. Przy ComfyUI i SwarmUI pole może zostać puste. Wpisz tam model tylko wtedy, gdy workflow używa `%model%`.
5. Otwórz model wideo i kliknij **Test video** (test wideo), żeby go sprawdzić.

Każda usługa wpisuje domyślny adres, a tam, gdzie ma to zastosowanie, także domyślny model. NanoGPT nie ma modelu domyślnego, więc wybierz model samodzielnie.

| Usługa wideo | Model domyślny | Uwagi |
| --- | --- | --- |
| **Google Gemini** | `gemini-omni-1.2-flash` | Uruchamia Gemini Omni przez API Gemini. |
| **xAI / Grok** | `grok-imagine-video-1.5` | Wideo Grok Imagine przez API xAI Videos. |
| **OpenRouter** | `google/veo-3.1` | Pokazuje modele wideo, które OpenRouter obecnie oferuje. |
| **NanoGPT** | brak, wybierz model | Modele wideo przez NanoGPT. |
| **Atlas Cloud** | `google/veo3.1/text-to-video` | Hostowane modele text-to-video i image-to-video. |
| **Seedance 2.0** | `seedance-2-0` | Tryby: z tekstu, z pierwszej klatki oraz z pierwszej i ostatniej klatki. |
| **Kling** | `kling-4.5-preview` | Własne modele Kling, z kluczem API z serwisu Kling. |
| **ComfyUI** | zależny od workflow | Lokalne WAN i inne workflow wideo w formacie API. |
| **SwarmUI** | zależny od workflow | Workflow wideo ComfyUI uruchamiane przez twój serwer SwarmUI. |

22 października 2026 roku firma Google wyłączyła swoje modele Veo oraz `gemini-omni-flash-preview`. Jeśli twój model wideo Google nadal ma jedną z tych nazw, otwórz go i wybierz `gemini-omni-1.2-flash`.

Przy **ComfyUI** użyj adresu `http://127.0.0.1:8188` i wklej workflow wideo w formacie API do pola **ComfyUI workflow (required)** (workflow ComfyUI, wymagany). Opis symboli zastępczych i węzłów wyjściowych znajdziesz w przewodniku [Konfiguracja workflow w ComfyUI](comfyui.md#comfyui-video-workflows).

Przy **SwarmUI** Marinara wpisuje adres `http://127.0.0.1:7801`. Wklej workflow wideo w formacie API do pola **ComfyUI workflow (required)**. SwarmUI nie obsługuje symboli zastępczych `%reference_image_name%`, więc użyj `%reference_image%`. Jeśli twój serwer wymaga konta, wklej Swarm Auth token do pola **API key** (klucz API).

<a id="make-it-the-default-video-model"></a>

### Ustawienie domyślnego modelu wideo

Żeby używać modelu wideo, gdy czat nie ma własnego, ustaw zadanie **Video** w zakładce **Jobs** (zadania) panelu **Connections**. W **Chat settings** (ustawienia czatu) i w kreatorze konfiguracji gry widnieje ono jako **Default video provider** (domyślny dostawca wideo). Gdy nie ma ani modelu w czacie, ani domyślnego, akcje wideo pokazują ostrzeżenie z prośbą o wybór.

### Instrukcje do promptów wideo

Każdy model wideo ma pole **Video prompting instructions** (instrukcje promptów wideo). Napisz w nim AI, które tworzy twoje prompty wideo, czego oczekuje twój model wideo, na przykład ruchów kamery, długości promptu albo dźwięku. Te instrukcje kierują animacjami z galerii w trybie Roleplay, wiadomościami wideo w trybie Conversation oraz opcją **Image-aware shot planning** (planowanie ujęć z uwzględnieniem obrazu) agenta Storyboard. Jeśli AI skopiuje z nich do promptu całe zdanie, Marinara je usuwa. Wideo scen w trybie Game mode, klipy z rozmów i animowane wyrazy twarzy tworzą prompty osobno i pomijają to pole.

### Ustawienia domyślne wideo dla modelu

Model wideo ma panel **Video defaults** (domyślne ustawienia wideo) z domyślną długością klipu, proporcjami obrazu i rozdzielczością. Te ustawienia mają pierwszeństwo przed zastępczą długością obowiązującą w całej aplikacji.

Domyślna długość, zakres, proporcje obrazu i rozdzielczość dla każdej usługi:

- Gemini Omni: 10s, od 3 do 15s, 16:9, 720p.
- xAI / Grok: 10s, od 1 do 15s, 16:9, 720p.
- OpenRouter: 10s, 16:9, 720p. Panel oferuje długości i rozdzielczości, które OpenRouter podaje dla modelu. Dla modelu, którego nie ma na liście OpenRouter, oferuje od 1 do 60s.
- Atlas Cloud: 8s, od 1 do 60s, 16:9, 720p.
- Seedance 2.0: 5s, od 4 do 15s, 16:9, 720p.
- Kling: 10s, 16:9, 1080p. Panel oferuje długości i rozdzielczości wybranego modelu. Zobacz [Modele Kling](#kling-models).
- ComfyUI i SwarmUI: 5s, od 1 do 60s, 16:9, 720p.

<a id="seedance-reference-frames"></a>

### Klatki referencyjne w Seedance

Seedance musi pobrać obraz referencyjny przez publiczny link. Lokalny serwer Marinara Engine go nie ma, więc zwykła instalacja lokalna wymaga jednego dodatkowego kroku.

1. Otwórz model Seedance.
2. Włącz **Upload Seedance reference frames temporarily** (tymczasowe wgrywanie klatek referencyjnych Seedance). Klatka trafia pod tymczasowy publiczny link.
3. Opcjonalnie: ustaw **Temporary link lifetime** (czas życia tymczasowego linku). Wartość domyślna to 12 godzin.

Jeśli serwer Marinara Engine ma już publiczny adres, zamiast tego możesz ustawić zmienną środowiskową. Zobacz [Konfiguracja serwera](../CONFIGURATION.md).

## Tworzenie wideo w galerii

Czaty w trybie Roleplay i Game mode mogą tworzyć wideo sceny z poziomu galerii. Otwórz **Chat settings** i rozwiń sekcję **Gallery** (galeria). Galeria ma zakładkę **Images** (obrazy) i zakładkę **Videos** (filmy), każdą z licznikiem. To galeria czatu, a nie galeria na karcie postaci (zobacz [Galerie postaci i person](../characters/galleries.md)).

### W trybie Roleplay

Przycisk **Video** w rzędzie akcji na górze galerii tworzy klip z najnowszej odpowiedzi, tak samo jak `/video`. Dodaj opis po `/video`, żeby wskazać, co ma przedstawiać klip.

- **First frame**: klip korzysta z ustawienia **First frame** agenta Illustrator. To nowy obraz najnowszej odpowiedzi od agenta Illustrator (najpierw narysowany, potem animowany), awatar lub sprite postaci albo brak obrazu. Bez wybranej pierwszej klatki klip powstaje wyłącznie na podstawie fabuły.
- **Awatar**: klip zaczyna się od osoby wymienionej jako pierwsza w opisie, także od twojej persony. Wystarczy część imienia lub nazwiska, której nie ma nikt inny, zapisana wielką literą ("Lena" dla "Dr. Lena Kowalski"). Bez wskazanej osoby klip zaczyna się od postaci czatu.
- **Przegląd**: przy włączonej opcji **Przeglądaj prompty obrazów i wideo** możesz najpierw przejrzeć i poprawić prompt klipu.
- **Kontekst**: AI czyta tyle ostatnich wiadomości, ile agent Illustrator przy tworzeniu obrazu (ustawienie **Context size** (rozmiar kontekstu) agenta Illustrator w sekcji **Agent budget** (budżet agenta) na jego ekranie konfiguracji).
- **Bez obrazu**: gdy klip zaczyna się bez obrazu lub od awatara, AI samo opisuje scenę. Jego instrukcje to **Roleplay clip director** (reżyser klipów Roleplay) w **Ustawienia → Obrazy i wideo → Prompt overrides → Video prompt templates** (nadpisywanie promptów, szablony promptów wideo).

Gotowy klip odtwarza się bezpośrednio w czacie, pod najnowszą odpowiedzią, nawet jeśli obraz pochodzi z wcześniejszej. Klipy nie otwierają się same w pływającym okienku. Żeby wyświetlić klip w pływającym okienku, użyj przycisku **Pin video to chat** (przypięcie wideo do czatu) w zakładce **Videos**. Klip usuniesz z wiadomości jego przyciskiem **X**. Nadal zostaje w galerii.

### W trybie Game mode

Zanim zaczniesz: włącz **Enable scene videos** w **Chat settings → Agents → Illustrator** (ustawienia czatu, agenci, Illustrator). W nowej grze ta opcja jest wyłączona, a dopóki jest wyłączona, galeria nie pokazuje przycisków wideo.

1. Sprawdź, czy gra ma ilustrację sceny. Utworzysz ją przyciskiem **Illustrate**. Klip zaczyna się od najnowszej.
2. Kliknij przycisk **Video** w rzędzie akcji na górze galerii.
3. Jeśli opcja **Przeglądaj prompty obrazów i wideo** jest włączona (**Ustawienia → Obrazy i wideo → Ogólne generowanie**), przejrzyj lub popraw prompt i kliknij **Generate**. Anulowanie nie wysyła żadnego żądania.
4. Przycisk pokazuje **Generating...**, a baner informuje, że generowanie wideo trwa.
5. Po zakończeniu klip pojawia się w zakładce **Videos**.

Jeśli nie ma żadnej ilustracji, Marinara pokazuje komunikat "Generate a scene illustration before generating a scene video." Utwórz ją i spróbuj ponownie. Żeby animować wgrany obraz, zobacz [Animowanie jednego obrazu](#animate-one-picture).

<a id="animate-one-picture"></a>

### Animowanie jednego obrazu

1. Otwórz zakładkę **Images**.
2. Najedź kursorem na obraz.
3. Kliknij **Animate illustration** (ikona kliszy filmowej).

Przy włączonym przeglądaniu promptu okno pokazuje dokładny skompilowany prompt, czas trwania, proporcje obrazu i rozdzielczość dla tego obrazu. Twoja poprawka dotyczy tylko tego jednego klipu. W trybie Roleplay AI planujące ruch czyta tyle ostatnich wiadomości, ile agent Illustrator, kończąc na odpowiedzi, do której należy obraz. Jego instrukcje wielokrotnego użytku to **Roleplay gallery animation director** w **Ustawienia → Obrazy i wideo → Prompt overrides → Video prompt templates**.

Każdy klip w zakładce **Videos** odtwarza się na miejscu i pokazuje swoją długość oraz nazwę modelu. Użyj przycisku **Pin video to chat** albo **Download scene video**. Dopóki nie ma żadnych klipów, zakładka pokazuje napis **No videos yet**.

## Wybór usługi

Wszystkie dziewięć usług tworzy krótkie klipy z obrazu.

- **Google Gemini**: Gemini Omni, od 3 do 15 sekund w 720p lub 1080p.
- **xAI / Grok**: od 1 do 15 sekund, z krótszym limitem promptu niż większość innych usług.
- **OpenRouter**: wiele modeli wideo na jednym koncie. Marinara odczytuje z listy prowadzonej przez OpenRouter, co przyjmuje każdy model, i zmienia wybraną długość na najbliższą z podanych. Jeśli model nie oferuje twojej rozdzielczości, Marinara wybiera najbliższą wyższą. Twój obraz wysyła jako pierwszą klatkę albo jako obraz referencyjny, zależnie od tego, co przyjmuje model.
- **NanoGPT**: od 1 do 60 sekund, bez modelu domyślnego.
- **Atlas Cloud**: wczytuje aktualny katalog modeli wideo Atlas Cloud, najpierw modele image-to-video, każdy z ceną początkową za sekundę filmu. Jeśli to się nie uda, Marinara pokazuje modele startowe Veo 3.1 i Seedance 2.0. Możesz wpisać dokładny identyfikator modelu. Ograniczenia modelu nadal obowiązują.
- **Seedance 2.0**: od 4 do 15 sekund, z trybem pierwszej klatki oraz pierwszej i ostatniej klatki. Wymaga publicznego linku do obrazu referencyjnego.
- **Kling**: od 3 do 45 sekund, zależnie od modelu. Zobacz [Modele Kling](#kling-models).
- **ComfyUI**: generowanie lokalne przez twój workflow w formacie API. Marinara wgrywa obraz referencyjny bezpośrednio, gdy workflow używa `%reference_image_name%`.
- **SwarmUI**: generowanie lokalne przez twój workflow i serwer SwarmUI. Obraz referencyjny trafia do workflow przez `%reference_image%`.

Zadania wideo trwają długo. Usługa uruchamia zadanie, a Marinara czeka i sprawdza, aż klip będzie gotowy. Jeden klip może zająć kilka minut. Duże lokalne modele WAN mogą potrzebować więcej niż domyślne 30 minut. Zwiększ **Video generation** (generowanie wideo) w **Settings → Advanced → Request timeouts** (ustawienia, zaawansowane, limity czasu żądań) i uruchom aplikację Marinara Engine ponownie.

### Różnice między modelami Atlas Cloud

Modele Atlas Cloud nie przyjmują jednakowych ustawień. Przed każdym żądaniem Marinara odczytuje opublikowany schemat wejściowy modelu z `static.atlascloud.ai` i dopasowuje do niego twoje ustawienia domyślne.

- Marinara umieszcza obraz źródłowy w polu obrazu używanym przez dany model.
- Marinara zmienia długość klipu na najbliższą długość oferowaną przez model. Dla modelu ograniczonego do 5 lub 10 sekund domyślne 8 sekund zmienia się na 10.
- Jeśli model nie oferuje twojej rozdzielczości, Marinara wybiera najbliższą wyższą, a gdy wyższej nie ma, najwyższą dostępną. Modele przyjmujące rozmiar w pikselach otrzymują najbliższe `width*height` dla twoich proporcji i rozdzielczości.
- Marinara pomija ustawienie, którego model nie obsługuje, więc obowiązuje wartość domyślna modelu.

Log serwera wymienia wszystkie zmienione wartości w wierszu zaczynającym się od `[video-gen/atlas-cloud] fitted request`. Jeśli nie da się odczytać schematu, Marinara wysyła takie samo ogólne żądanie jak wcześniej.

Do wideo scen wybierz model image-to-video. Model text-to-video nie ma pola obrazu. Pomija twój obraz i tworzy niezwiązany klip na podstawie promptu, a log serwera to odnotowuje. **Test video** wysyła zwykły gradient jako pierwszą klatkę, gdy model wymaga obrazu, więc modele image-to-video mogą przejść test.

Wiele modeli Atlas Cloud ma własne pola wejściowe, takie jak `negative_prompt`, `seed`, `generate_audio`, `shot_type`, `enable_prompt_expansion` lub listy LoRA.

1. Otwórz model Atlas Cloud i wybierz lub wpisz model.
2. Rozwiń **Video defaults**, a potem **Atlas Cloud setup** (konfiguracja Atlas Cloud).
3. Znajdź **Model options** (opcje modelu) pod ustawieniami długości, proporcji i rozdzielczości.

Na górze **Model options** znajduje się lista długości, rozdzielczości, rozmiarów klatek i proporcji obsługiwanych przez model. Przy modelu text-to-video pojawia się też ostrzeżenie. Każda opcja ma nazwę i opis z Atlas Cloud i zaczyna od **Model default** (wartość domyślna modelu), z wartością domyślną w nawiasach. Opcja pozostawiona na **Model default** nie jest wysyłana. Zmień opcję, żeby wysyłać własną wartość przy każdym filmie z tego modelu, także przy **Test video**. Pola list i obiektów, na przykład LoRA, przyjmują JSON.

Wybory są zapisywane osobno dla każdego modelu. **Reset model options** (zresetowanie opcji modelu) usuwa je dla bieżącego modelu. Kliknij **Save** (Zapisz), żeby zachować zmiany. Jeśli zapisana opcja przestanie pasować do modelu, Marinara pominie ją i wymieni w wierszu logu.

<a id="kling-models"></a>

### Modele Kling

**Kling** tworzy klipy przez własne API Kling, z twoim kluczem API. Utwórz klucz na stronie [kling.ai/dev/api-key](https://kling.ai/dev/api-key). Para kluczy starszego typu, klucz dostępu i klucz tajny, nie działa.

Za API Kling płaci się jednostkami, które kupujesz z góry na [stronie z cennikiem Kling](https://kling.ai/dev/pricing). Subskrypcja aplikacji Kling ich nie obejmuje.

| Model | Długość | Rozdzielczość | Obrazy |
| --- | --- | --- | --- |
| `kling-4.5-preview` | od 3 do 45s | 480p, 1080p | Pierwsza i ostatnia klatka |
| `kling-4.0` | od 3 do 30s | 720p, 1080p | Pierwsza i ostatnia klatka |
| `kling-4.0-flash` | od 3 do 20s | 720p | Pierwsza klatka |
| `kling-3.0-turbo` | od 3 do 15s | 720p, 1080p | Pierwsza klatka |

- Jeśli model nie oferuje twojej długości lub rozdzielczości, Marinara wybiera najbliższą z oferowanych.
- Klip, który zaczyna się od obrazu, zachowuje proporcje tego obrazu. Ustawienie proporcji dotyczy klipów bez obrazu.
- `kling-3.0-turbo` czyta prompty o długości do 2 500 znaków. Dłuższy prompt Marinara skraca.
- **Connect** oraz **Test** (testuj) w menu **⋯** konta sprawdzają klucz API i nic nie kosztują. **Test video** tworzy klip i zużywa jednostki.

## Tworzenie wideo w Game assets

Tryb Game mode ma drugie miejsce do tworzenia wideo sceny: **Game assets**. Kliknij jego przycisk z folderem blisko prawego górnego rogu czatu. Na komputerze otwiera się w oknie, a na telefonie jako panel na całą szerokość ekranu. Jeśli przeniesiono go do Chat settings, otwórz tam sekcję **Game assets**.

1. Otwórz **Game assets**.
2. Kliknij **Generate video** ("Generate a scene video from the latest illustration").
3. Gotowy najnowszy klip odtwarza się w tym miejscu.

Przycisk **Generate video** pojawia się, gdy opcja **Enable scene videos** jest włączona. Pozostaje nieaktywny, dopóki nie ma ilustracji sceny i modelu wideo, własnego modelu gry albo domyślnego modelu **Video**. W galerii może pojawić się komunikat "Choose a video generation connection in Game settings first." (wybierz model wideo dla gry albo ustaw domyślny) albo "Generate a scene illustration before generating a scene video." Gdy klip się nie uda, panel pokazuje "Scene video generation failed." Spróbuj ponownie, a przy powtarzających się błędach sprawdź klucz.

## Wybór modelu wideo dla czatu

Każdy czat wybiera własny model wideo na karcie **Illustrator**, w **Chat settings → Agents → Illustrator → Scene videos** (ustawienia czatu, agenci, Illustrator, wideo scen).

- Tryb **Roleplay**: **Scene videos** ("Generate manual MP4 scene videos from gallery images") ma jedną kontrolkę, listę modeli wideo.
- Tryb **Game mode**: najpierw włącz **Enable scene videos** (włączenie wideo scen). W nowej grze ta opcja jest wyłączona. Poniżej pojawia się wtedy **Scene videos** ("Generate MP4 scene videos from game illustrations") z większą liczbą kontrolek. Lista modeli wideo wybiera model. **Game video prompt** to szablon decydujący o tym, jak animuje się obraz. Wbudowany szablon domyślny to **Cinematic scene video**. Żeby zmienić jego tekst, edytuj **Game video** w **Settings → Images & video → Prompt overrides → Video prompt templates**.

Szablon **Game video prompt** steruje ręcznymi filmami z galerii i z **Game assets** w trybie Game mode. Animacje z galerii w trybie Roleplay korzystają zamiast tego z ustawienia **Roleplay gallery animation director**. Agent Storyboard ma własny domyślny szablon **Storyboard video prompt**. Każdy czat może go nadpisać w **Chat settings → Agents → Storyboards**. Zresetowanie przywraca wartość domyślną agenta Storyboard.

Przy tworzeniu czatu w trybie Game mode kreator konfiguracji ma wybór modelu wideo w kroku **Features**, po włączeniu opcji **Illustrator**.

## Ustawienia generowania wideo

Część ustawień domyślnych wideo obowiązuje w całej aplikacji. Otwórz **Ustawienia → Obrazy i wideo** i znajdź sekcję **Video generation** ("Set default clip lengths for Game, Gallery, and Calls").

- **Default scene video length** (domyślna długość wideo sceny): używana tylko wtedy, gdy wybrany model wideo nie ma własnej długości. Wartość domyślna to 10 sekund. Zakres wynosi od 1 do 60.
- **Video prompt templates**, w sekcji **Prompt overrides** tej samej zakładki: edycja szablonów promptów wideo wielokrotnego użytku. **Roleplay gallery animation director** ustala instrukcje wysyłane do modelu Prompt model przed powstaniem klipu z galerii w trybie Roleplay. Jego zmienna `${durationSeconds}` zostaje zastąpiona długością klipu.
- **Maks. liczba filmów na odpowiedź**: ile wiadomości wideo postacie Conversation mogą wysłać w jednej odpowiedzi i ile klipów agent Illustrator dodaje do jednej odpowiedzi Roleplay. Wartość domyślna to 3. Zakres wynosi od 1 do 10. Każda postać Conversation wysyła najwyżej jeden klip. Ten limit ma znaczenie w czatach grupowych i gdy prosisz o kilka filmów naraz. Zwiększ wartość, żeby więcej postaci mogło wysłać klip. Zmniejsz ją, żeby oszczędzić żądania. Klipy ponad limit są pomijane. `/video` i przycisk **Video** w galerii nie wliczają się do limitu.
- **Animated expression length** należy do animowanych sprite'ów portretowych. Zobacz [Animowane wyrazy twarzy](animated-expressions.md).

## Storyboardy

Agent Storyboard do pobrania zamienia scenę w uporządkowane obrazy klatek kluczowych i może je animować za pomocą twojego modelu wideo. Zobacz [Przewodnik po agencie Storyboard](../game/storyboard.md). Workflow LTX 2.3 w ComfyUI opisuje przewodnik [Storyboardy LTX 2.3 w trybie Game mode](ltx-2-3-storyboards.md).

## Rozwiązywanie problemów

### "Choose a video generation connection"

Czat nie ma modelu wideo i nie ma modelu domyślnego. Otwórz **Chat settings → Agents → Illustrator → Scene videos** i wybierz model albo [ustaw domyślny](#make-it-the-default-video-model). W trybie Game mode najpierw włącz tam **Enable scene videos**. Jeśli lista jest pusta, dodaj go w panelu **Connections**.

### "Generate a scene illustration before generating a scene video"

W trybie Game mode przycisk **Video** wymaga ilustracji sceny. Utwórz ją przyciskiem **Illustrate** albo kliknij **Animate illustration** na obrazie, który już masz. Tryb Roleplay może utworzyć klip na podstawie samej fabuły, gdy nie wybrano pierwszej klatki.

### Wideo powstaje bardzo długo

To normalne. Google, xAI, OpenRouter, NanoGPT, Atlas Cloud, Seedance i Kling uruchamiają zadanie, a Marinara czeka na jego zakończenie. Jeden klip może zająć kilka minut.

### Seedance nie potrafi odczytać obrazu referencyjnego

Seedance potrzebuje publicznego linku do obrazu. Na serwerze lokalnym włącz **Upload Seedance reference frames temporarily** w modelu Seedance. Zobacz [Klatki referencyjne w Seedance](#seedance-reference-frames).

### Kling odmawia utworzenia klipu

Komunikat zwykle zaczyna się od powodu podanego prostymi słowami, a po nim następuje komunikat samego serwisu Kling. Jeśli twoje jednostki się skończyły lub straciły ważność, kup nowe na [stronie z cennikiem Kling](https://kling.ai/dev/pricing). Jeśli Kling odrzuca obraz, użyj takiego, którego każdy bok ma co najmniej 300 pikseli.

### Żądania wideo ciągle kończą się błędem

Sprawdź, czy konto ma poprawny klucz API i dostęp do wideo. Otwórz konto w panelu **Connections** i potwierdź klucz oraz model. Limity czasu po stronie serwera opisuje [Konfiguracja serwera](../CONFIGURATION.md).

## Powiązane przewodniki

- [Animowane wyrazy twarzy](animated-expressions.md)
- [Przewodnik po agencie Storyboard](../game/storyboard.md)
- [Storyboardy LTX 2.3 w Game mode](ltx-2-3-storyboards.md)
- [Obsługiwani dostawcy AI](../connections/providers-reference.md)
- [Konfiguracja serwera](../CONFIGURATION.md)
