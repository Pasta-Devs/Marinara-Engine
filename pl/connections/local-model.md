# Konfiguracja modelu wbudowanego

**Built-in model** (model wbudowany) to mały model AI, który Marinara pobiera i uruchamia na twoim komputerze. Nie potrzebuje klucza API ani konta w internecie, a nic nie opuszcza twojego komputera.

Jest mały, więc nadaje się do pomocniczej pracy w tle: agentów typu tracker (pomocników, którzy śledzą szczegóły fabuły), efektów scen w trybie Game Mode, embeddingów lorebooków i sprawdzeń decyzyjnych. Na dobry roleplay czy poprawki Professor Mari jest za słaby. Do nich użyj mocniejszego konta. Zobacz [Łączenie z dostawcą AI](connecting-to-a-provider.md).

Znajdziesz go na karcie **Built-in** (Wbudowane) panelu **Connections** (Połączenia), w sekcji **On this device** (Na tym urządzeniu), razem z innymi modelami, które Marinara może tam uruchamiać: **Built-in decision model** (Wbudowany model decyzyjny), **Built-in model (embeddings)** (Wbudowany model (embeddingi)), wbudowanym głosem i modelem dyktowania. Jeśli brakuje tam **Built-in model**, masz instalację "Lite", czyli odchudzoną wersję bez lokalnego środowiska uruchomieniowego.

## Pobieranie modelu wbudowanego

Zanim zaczniesz, upewnij się, że masz wolne miejsce na dysku i pamięć (RAM) na model. Rozmiary podaje tabela poniżej.

1. Kliknij **Connections** na górnym pasku, a następnie kartę **Built-in**.
2. Kliknij **Built-in model**. Pokazuje **Not downloaded** (Nie pobrano). Otworzy się jego strona.
3. Kliknij **Runtime settings** (Ustawienia środowiska uruchomieniowego). Otworzy się okno o tytule **Built-in model**.
4. W sekcji **Which model?** (który model?) wybierz model. **Gemma 4 E2B — Q8 (Best Quality)** ma etykietę **Recommended** (zalecany). Jeśli twój komputer ma mało pamięci, wybierz **Q4_K_M**. Potrzebuje około 3,4 GB RAM zamiast 5,4 GB.
5. Kliknij przycisk **Download** na dole. Pokazuje rozmiar modelu, na przykład **Download 5.0 GB**.
6. Poczekaj. Okno pokazuje trzy kroki: **Install runtime** (instalacja środowiska uruchomieniowego), **Download model** (pobranie modelu) i **Start and test** (uruchomienie i test). Środowisko uruchomieniowe to program, który uruchamia model. Jeśli go brakuje, Marinara najpierw je instaluje.
7. Gdy okno pokaże nazwę modelu z zieloną kropką, kliknij **Test** (test). Ramka o tytule **Local test message** (lokalna wiadomość testowa) pokazuje **Succeeded** (udało się) i czas odpowiedzi.
8. Kliknij **Done** (gotowe).

Wiersz **Built-in model** pokazuje teraz stan modelu, na przykład **Running** (Działa), i zadania, które wykonuje. Jeśli poprosi o to komunikat, uruchom aplikację Marinara Engine całkowicie od nowa, zanim użyjesz modelu.

Aby szybko pobrać model bez otwierania okna, kliknij **Download** (Pobierz) w wierszu **Built-in model** albo **Download now** (Pobierz teraz) na jego stronie. Marinara pobierze mniejszy preset (Q4_K_M lub 4-bitowy MLX na Apple Silicon).

Jeśli to nie zadziałało:

- **Sidecar runtime install is disabled** (komunikat o błędzie). Instalacja środowiska uruchomieniowego to działanie chronione. Zobacz [Zezwolenie na instalację środowiska uruchomieniowego](#allow-runtime-installs).
- **Local runtime failed to start.** Zobacz [Rozwiązywanie problemów](#troubleshooting).
- **Download failed.** Okno pokazuje błąd. Sprawdź połączenie z internetem i wolne miejsce na dysku, a potem ponownie kliknij przycisk pobierania.

Gdy nie ma jeszcze kont, pusty panel **Connections** pyta **Where do your models come from?** (Skąd pochodzą twoje modele?). Przycisk **Built-in model** otwiera tę samą stronę.

### Gotowe presety

Okno proponuje dwa gotowe presety modelu Gemma 4 E2B, niewielkiego modelu firmy Google. Komputery z układem Apple Silicon dostają zamiast plików GGUF wersje MLX. GGUF i MLX to dwa formaty plików dla modeli lokalnych. Rozmiary poniżej to wartości, które pokazuje okno (w GB, gdzie 1 GB to 1024 × 1024 × 1024 bajtów).

| Preset | Pobieranie | RAM w trakcie pracy |
| --- | --- | --- |
| Q8 (Best Quality) | 5,0 GB | 5,4 GB |
| Q4_K_M (Smaller, Faster) | 3,0 GB | 3,4 GB |

Na Apple Silicon pojawiają się zamiast nich dwa presety MLX:

| Preset | Pobieranie | RAM w trakcie pracy |
| --- | --- | --- |
| 8-bit MLX (Best Quality) | 5,5 GB | 7,0 GB |
| 4-bit MLX (Smaller, Faster) | 3,4 GB | 4,5 GB |

Marinara trzyma na dysku jeden model wbudowany naraz. Wybór innego modelu zastępuje poprzedni. Żeby później zmienić model, otwórz stronę modelu, kliknij **Runtime settings**, a następnie **Change model** (zmiana modelu) w oknie **Built-in model**. Na stronie modelu przyciski obok pola **Model** (model) (**Q8** i **Q4**, z ich rozmiarami) przełączają między presetami i najpierw proszą o potwierdzenie rozmiaru pobierania.

### Własny model

W sekcji **Your own model** (własny model) możesz użyć modelu GGUF z serwisu Hugging Face (publicznej platformy z modelami) albo pliku na komputerze, na którym działa Marinara.

1. Kliknij **Your own model**, a potem wybierz zakładkę: **Hugging Face** albo **File on the server** (plik na serwerze).
2. Na zakładce **Hugging Face** wpisz nazwę repozytorium w formacie `owner/repo`, a potem kliknij **Find files** (znajdź pliki). Wybierz jeden plik z listy.
3. Na zakładce **File on the server** wpisz pełną ścieżkę do pliku `.gguf`. Marinara używa pliku tam, gdzie leży, i go nie kopiuje.
4. Kliknij przycisk na dole: **Download** albo, dla pliku na serwerze, **Use this file** (użyj tego pliku).

Na Apple Silicon przycisk **Find files** nosi nazwę **Validate repo** (sprawdź repozytorium), a repozytorium musi być natywnie w formacie MLX. Plik GGUF na serwerze nadal tam działa i korzysta z llama.cpp zamiast z MLX.

## Używanie modelu wbudowanego do zadań pomocniczych

Po pobraniu modelu kliknij **Built-in model** na karcie **Built-in**. Jego strona pokazuje stan modelu, zużycie pamięci i pole **Used by** (używany przez) oraz ma te kontrolki:

| Kontrolka | Co robi |
| --- | --- |
| **Use for tracker agents (roleplay)** | Uruchamia model dla agentów typu tracker. Domyślnie wyłączony. |
| **Use for game scene analysis** | Uruchamia go dla efektów scen w trybie Game Mode, takich jak tła, muzyka i pogoda. Domyślnie włączony. |
| **Use the built-in model for all tracker agents** | Kieruje wszystkich wbudowanych agentów typu tracker na ten model. Nie włącza samych agentów. |

Gdy oba przełączniki są wyłączone, model nie uruchamia się sam. Startuje, gdy włączysz jeden z nich albo gdy użyje go czat lub zadanie. Gdy nic go nie używa przez 15 minut, Marinara wyładowuje go z pamięci, dopóki znów nie będzie potrzebny. Ten czas zmienia opcja **When unused** (gdy nieużywany) na tej stronie. O włączaniu agentów przeczytasz w przewodniku [Memory Recall i podsumowania czatu](../agents/memory.md).

W konfiguracji trybu Game Mode pole **Scene effects model** (model efektów scen) może korzystać z modelu wbudowanego. Zobacz [Game Mode: pierwsze kroki](../game/getting-started.md).

### Embeddingi lorebooków

Embeddingi to liczby, dzięki którym lorebook lub funkcja Memory Recall mogą wyszukiwać po znaczeniu. Użyj do nich osobnego modelu **Built-in model (embeddings)**. Zobacz [Używanie wbudowanego modelu embeddingów](#use-the-built-in-embedding-model).

Sam model wbudowany też może tworzyć embeddingi. W panelu **Semantic search (embeddings)** (Wyszukiwanie semantyczne (embeddingi)) lorebooka wybierz **Built-in model** jako źródło. W ustawieniach środowiska uruchomieniowego ustaw **Embedding endpoint** (punkt końcowy embeddingów) na **Mean** (Średnia) i najpierw włącz **Use for tracker agents (roleplay)** albo **Use for game scene analysis**, bo inaczej zapytanie kończy się błędem. Ta droga wymaga środowiska GGUF, więc nie działa w środowisku MLX na Apple Silicon. Zobacz [Wyszukiwanie semantyczne w lorebookach](../lorebooks/semantic-search.md).

### Model decyzyjny

Model wbudowany możesz też wybrać jako swój model decyzyjny. Zobacz [Używanie modelu wbudowanego](decision-models.md#use-the-built-in-model). Informacje o wyspecjalizowanym modelu decyzyjnym działającym obok niego znajdziesz w sekcji [Instalowanie wbudowanego modelu decyzyjnego](#install-the-built-in-decision-model).

### Model czatu

Żeby czatować z modelem wbudowanym:

1. Otwórz czat Conversation albo Roleplay i kliknij przycisk modelu w polu wiadomości (ikona linku).
2. W oknie **Model for this chat** (model dla tego czatu) wybierz **Built-in model**. Ta pozycja jest na dole listy. Jeśli model nie jest jeszcze pobrany, jej wybór otwiera konfigurację.
3. Wyślij wiadomość. Model jest mały, więc odpowiedzi mogą być wolne, krótkie albo słabej jakości.

<a id="use-the-built-in-embedding-model"></a>

## Używanie wbudowanego modelu embeddingów

**Built-in model (embeddings)** to osobny model embeddingów, który Marinara uruchamia na twoim komputerze, bez konta. Obsługuje wyszukiwanie semantyczne w lorebookach i funkcję Memory Recall. Działa w programie llama.cpp instalowanym przez model wbudowany, więc najpierw pobierz model wbudowany.

1. Kliknij **Connections** na górnym pasku, a następnie kartę **Built-in**.
2. Kliknij **Built-in model**, a następnie przewiń do **Built-in model (embeddings)**.
3. Wybierz model w polu **Model**.
4. Kliknij **Download** z nazwą i rozmiarem modelu, a następnie potwierdź. Okno pokazuje rozmiar pobierania, zużycie pamięci i licencję.
5. Kliknij **Use for Embeddings** (Używaj do embeddingów), żeby przypisać model do zadania **Embeddings** (Embeddingi).

| Model | Pobieranie | Zastosowanie |
| --- | --- | --- |
| Qwen3-Embedding-0.6B (**Recommended**) | 0,64 GB | Najlepsze wyniki dla tekstu, długie teksty |
| EmbeddingGemma-300M | 0,33 GB | Słabsze komputery, krótsze teksty |
| Nemotron-3.5-Embed-1B | 2,06 GB | Tekst i obrazy |

Nemotron-3.5-Embed-1B odczytuje też obrazy. Gdy wybierzesz go jako model **Embeddings**, [Knowledge Retrieval](../agents/knowledge-sources.md#search-files-by-page) znajduje strony PDF na podstawie tego, co przedstawiają, [Dopasowywanie zasobów po znaczeniu](../game/game-assets.md#match-assets-by-meaning) analizuje obrazy tła, a [ponowne używanie teł](../media/illustrator-agent.md#check-pictures-with-a-decision-model) analizuje obrazy z twojej biblioteki. Potrzebuje więcej pamięci (około 3,6 GB podczas pracy) i odczytuje obraz w około 10-15 sekund na procesorze, szybciej na karcie graficznej. Jego pobranie obejmuje też nowszą wersję programu llama.cpp używaną przez modele decyzyjne, jeśli nie ma jej jeszcze na komputerze. Nie obsługuje języka polskiego.

**Runs on** (Działa na) pozwala wybrać **Graphics card** (Karta graficzna, opcja domyślna, która w razie potrzeby używa procesora) lub **Processor only** (Tylko procesor). **Remove files** (Usuń pliki) zatrzymuje model i usuwa jego pliki.

Zmiana modelu jest bezpieczna: Marinara nigdy nie miesza wektorów z dwóch modeli. Po zmianie ponownie zwektoryzuj lorebooki i wspomnienia. Wektory stron plików, dopasowania zasobów i obrazów tła są tworzone ponownie automatycznie. Ustawienia embeddingów w kontach opisuje sekcja [Embeddingi](providers-reference.md#embeddings).

<a id="install-the-built-in-decision-model"></a>

## Instalowanie wbudowanego modelu decyzyjnego

**Built-in decision model** to wyspecjalizowany model decyzyjny, który Marinara pobiera i uruchamia na twoim komputerze obok modelu wbudowanego. Nic nie opuszcza twojego komputera. Model decyzyjny potrzebuje dodatkowej pamięci poza tą, której używa model czatu. W wyborze modelu do zainstalowania pomoże sekcja [Który wbudowany model decyzyjny wybrać](decision-models.md#which-built-in-decision-model).

1. Kliknij **Connections** na górnym pasku, a następnie kartę **Built-in**.
2. Kliknij **Built-in model**, a następnie przewiń do **Built-in model (decisions)** (Wbudowany model (decyzje)). W instalacji Lite ta strona zawiera tylko model decyzyjny.
3. Wybierz model z listy **Model**. Pod nią zobaczysz jego opis, następnie **Answers** (Odpowiedzi) i **Reads** (Odczytuje) (zobacz [Co zawiera strona modelu](decision-models.md#what-a-model-page-lists)), obsługiwane języki i licencje.
4. Kliknij **Download** z nazwą i rozmiarem modelu. Potwierdź rozmiar, ocenę sprzętu i licencje. Wcześniej nic nie jest pobierane.
5. Kliknij **Use for Decision** (Używaj do Decyzji) albo kliknij **Decision** (Decyzje) na karcie **Jobs** (Zadania) i wybierz **Built-in model (decisions)**.

Zanim cokolwiek pobierze, Marinara sprawdza, czy komputer może uruchomić model: system, funkcje procesora, kartę graficzną i jej biblioteki oraz wolną pamięć. Model, który nie może działać, pozostaje na liście z oznaczeniem **(cannot run here)** (nie może tu działać) i wyjaśnieniem przyczyny.

Po uruchomieniu modelu jego strona pokazuje też **On this computer** (Na tym komputerze) z czasem pracy na tym urządzeniu: dla kilku tur czatu, obrazu oraz klipu w przypadku modeli, które je odczytują. Czasy pochodzą z twojego komputera, więc pokazują, jak bardzo odczyt obrazu spowalnia sprawdzanie stwierdzenia.

Aby zmienić model, wybierz inny z listy. Wcześniej pobrany model ma oznaczenie **(downloaded)** (pobrany), a **Use this model** (Użyj tego modelu) przełącza na niego bez ponownego pobierania.

Pozostałe kontrolki na stronie:

- **Turn off** (Wyłącz) zatrzymuje model i zachowuje jego pliki. **Turn on** (Włącz) uruchamia go ponownie.
- **Runs on** wybiera kartę na komputerze z kilkoma kartami NVIDIA. Gdy zmienisz kartę, model zatrzyma się, a następnie uruchomi ponownie na nowej karcie.
- **Starts** (Uruchamia się) ma domyślną wartość **When an agent first needs it** (Gdy agent pierwszy raz go potrzebuje) lub **With Marinara** (Razem z Marinarą).
- **Install from a repository** (Zainstaluj z repozytorium) przyjmuje model decyzyjny z serwisu Hugging Face w formacie `owner/model-name`: checkpoint Open-Jev, plik GGUF deklarujący się jako model decyzyjny lub pakiet Valen GGUF. Dodaj `:Q8_0` po nazwie, żeby wybrać jeden rozmiar GGUF. Kliknij **Check** (Sprawdź). Marinara odczytuje informacje zawarte w plikach i pokazuje rozmiar oraz licencje. Repozytorium, którego nie może zweryfikować, jest odrzucane z podaniem przyczyny. Następnie kliknij **Download and install this one** (Pobierz i zainstaluj ten).
- **Remove files** usuwa model i jego środowisko uruchomieniowe.
- **Reinstall** (Zainstaluj ponownie) pojawia się, gdy zainstalowany model nie może się uruchomić, ponieważ jego pliki lub środowisko uruchomieniowe są nieobecne albo nieaktualne, zwykle po aktualizacji. Model ma oznaczenie **Needs reinstall** (Wymaga ponownej instalacji). Ponowna instalacja zachowuje już pobrane, kompletne pliki, więc zwykle ponownie pobiera się tylko środowisko uruchomieniowe.

Pierwsza odpowiedź modelu po uruchomieniu jest wolniejsza, więc podczas wczytywania Marinara zadaje jedno pytanie na rozgrzewkę. Jeśli się to nie uda, model i tak się uruchomi, a opóźnienie wystąpi przy pierwszym właściwym pytaniu. Jeśli model zatrzyma się zaraz po uruchomieniu, strona poda przyczynę, na przykład brak potrzebnej funkcji procesora.

## Ustawienia środowiska uruchomieniowego

Żeby je otworzyć, kliknij **Runtime settings** na stronie modelu albo **Settings** (Ustawienia) w oknie **Built-in model**. Są podzielone na cztery grupy. Listy rozwijane i przełączniki zapisują się od razu. Pola liczbowe zapisują się po kliknięciu **Apply settings** (zastosowanie ustawień). **Physical batch size** i **Custom GPU layers** mają własne przyciski **Apply** (zastosowanie).

**Speed** (szybkość)

| Ustawienie | Domyślnie | Co robi |
| --- | --- | --- |
| **Runtime target** | Auto detect | Rodzina kart graficznych, pod którą Marinara instaluje środowisko. |
| **GPU offload** | Auto offload | Ile pracy trafia na kartę graficzną. Wybierz **Auto offload**, **CPU only** albo **Custom GPU layers** (od 1 do 1024). |

**Memory** (pamięć)

| Ustawienie | Domyślnie | Co robi |
| --- | --- | --- |
| **Context window** | 8192 | Ile tekstu model czyta naraz, w tokenach. Co najmniej 512. |
| **KV cache type** | f16 | Jak model przechowuje to, co przeczytał. Wybierz f16, q8_0 albo q4_0. Dwa ostatnie zużywają mniej pamięci i wymagają obsługi Flash Attention. |

**Replies** (odpowiedzi)

| Ustawienie | Domyślnie | Co robi |
| --- | --- | --- |
| **Max response tokens** | 4096 | Najdłuższa odpowiedź, jaką model może napisać. Co najmniej 64. |
| **Temperature** | 0.3 | Jak losowe są odpowiedzi. Od 0 do 2. |
| **Top P** | 0.95 | Ograniczenie doboru słów. Powyżej 0, najwyżej 1. |
| **Top K** | 64 | Ograniczenie doboru słów. Od 0 do 500. |

**Expert** (ustawienia eksperckie)

| Ustawienie | Domyślnie | Co robi |
| --- | --- | --- |
| **Native tool calls** | On | Pozwala modelowi używać narzędzi. Professor Mari i własni agenci wymagają, żeby było włączone. |
| **At once** (Jednocześnie) | Automatycznie | Ile żądań model przetwarza jednocześnie. Każde żądanie przechowuje w pamięci własną kopię kontekstu. **Auto** (Automatycznie) wybiera 2, gdy jest miejsce na oba, a w przeciwnym razie 1, i pokazuje swój wybór, na przykład **Auto (2 now)** (Automatycznie (teraz 2)). Możesz też wybrać 1, 2, 3, 4, 6 lub 8. |
| **Embedding endpoint** | None | Jak model zamienia tekst na liczby na potrzeby wyszukiwania w lorebookach. Do embeddingów lorebooków wybierz **Mean**. |
| **Physical batch size** | 512 | Ilość tekstu w jednej partii embeddingów lorebooka. Od 128 do 32768. Podnieś tę wartość, gdy długie wpisy się nie udają. Gemma często działa z 1024. |

Niektóre ustawienia zależą od systemu:

- **Runtime target** w systemach Windows i Linux (x64) oferuje Auto detect, NVIDIA GPU, AMD GPU, Intel GPU, Vulkan GPU, CPU only i System llama-server. Inne systemy oferują mniej opcji.
- Na Apple Silicon akcelerator wybiera za ciebie MLX. **Runtime target** i **GPU offload** pokazują tylko notatkę, a **KV cache type**, **Native tool calls**, **Embedding endpoint** i **Physical batch size** się nie pojawiają.
- **Max response tokens** nie ogranicza analizy scen w trybie Game Mode, która ma własny limit.
- **Diagnostics** (diagnostyka) w grupie **Expert** pokazuje kompilację środowiska uruchomieniowego, wykrytą kartę graficzną i ostatnie polecenie uruchomienia.

<a id="allow-runtime-installs"></a>

### Zezwolenie na instalację środowiska uruchomieniowego

Instalacja i ponowna instalacja środowiska uruchomieniowego to działanie chronione. Instalacje jednym kliknięciem w systemie Windows zezwalają na nie za ciebie. W systemach macOS i Linux oraz w kontenerze Docker zrób jedną z tych rzeczy, a potem spróbuj ponownie:

- Wpisz sekret administratora w **Settings → Advanced → Server & Updates → Admin Access** (ustawienia, zaawansowane, serwer i aktualizacje, dostęp administracyjny). Sekret administratora to drugie hasło do ryzykownych działań. Tworzysz go w sekcji **Admin Access** na komputerze, na którym działa serwer, albo ustawiasz jako `ADMIN_SECRET` w pliku `.env` serwera. Zobacz [Admin Access](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- Dodaj `SIDECAR_RUNTIME_INSTALL_ENABLED=true` do pliku `.env` serwera, a potem uruchom ponownie aplikację Marinara Engine. Plik `.env` to plik tekstowy w folderze aplikacji Marinara Engine. Zobacz [Edycja pliku .env](../CONFIGURATION.md#edit-the-env-file).

Marinara pobiera tylko te wersje llama.cpp, MLX i uv, które zatwierdzono dla twojego wydania, i przed uruchomieniem czegokolwiek sprawdza rozmiar i sumę kontrolną SHA-256 każdego pliku.

## Lokalny model mowy

**Local speech model** (lokalny model mowy; **Built-in model (dictation)** (Model wbudowany (dyktowanie)) na karcie **Built-in**) zamienia twój głos na tekst na twoim komputerze na potrzeby rozmów w trybie Conversation. To model Whisper, czyli model zamiany mowy na tekst. Wymaga pakietu agenta **Calls**, który instalujesz w **Agents → Agent Organizer** (agenci, organizowanie agentów).

1. Kliknij **Connections** na górnym pasku, a następnie kartę **Built-in**.
2. Kliknij **Built-in model (dictation)**.
3. Wybierz model w polu **Model**.
4. Kliknij **Download** z nazwą i rozmiarem modelu.
5. Poczekaj na zakończenie pobierania. Zanim użyjesz Calls, uruchom aplikację Marinara Engine całkowicie od nowa.

| Model | Pobieranie | RAM w trakcie pracy |
| --- | --- | --- |
| Whisper Tiny (Multilingual) | około 180 MB | około 350 MB |
| Whisper Base (Multilingual) | około 320 MB | około 650 MB |

Tiny to najlepszy pierwszy wybór dla telefonów i starszych komputerów. Base dokładniej rozpoznaje niewyraźną mowę, ale wolniej startuje. Kliknij **Remove files** na jego stronie, żeby usunąć pobrany model. Te same opcje znajdziesz w sekcji **Local speech model** w ustawieniach zadania **Dictation** (Dyktowanie) na karcie **Jobs**. Odinstalowanie Calls też go usuwa.

Twój dźwięk zostaje na twoim komputerze. Do modelu czatu trafia tylko tekst. Żeby użyć tego modelu w rozmowie, ustaw wejście audio rozmowy na Local Whisper. Zobacz [Rozmowy audio i wideo w trybie Conversation](../conversation/calls.md). Jeśli zamiast tego wpiszesz własny serwer zamiany mowy na tekst w ustawieniach zadania **Dictation**, rozmowy wysyłają twoją mowę na ten serwer. Zobacz [Użyj własnego serwera zamiany mowy na tekst](../conversation/calls.md#use-your-own-speech-to-text-server).

<a id="troubleshooting"></a>

## Rozwiązywanie problemów

| Objaw | Rozwiązanie |
| --- | --- |
| **Sidecar runtime install is disabled** (komunikat o błędzie). | Zobacz [Zezwolenie na instalację środowiska uruchomieniowego](#allow-runtime-installs). |
| **Local runtime failed to start.** Okno pokazuje błąd i ścieżkę do pliku z logami. Strona modelu pokazuje **Local runtime unavailable**. | Kliknij **Retry startup** (ponowne uruchomienie). Jeśli to nie pomoże, kliknij **Reinstall runtime** (ponowna instalacja środowiska) albo wybierz inny **Runtime target**. **Continue without local AI** (kontynuacja bez lokalnej AI) wyłącza przełączniki pomocnicze i pozwala dalej korzystać z aplikacji Marinara Engine bez modelu. |
| Pobieranie środowiska uruchomieniowego zgłasza niezgodny rozmiar albo sumę kontrolną SHA-256. | Marinara odrzuciła plik. Zaktualizuj aplikację Marinara Engine i spróbuj ponownie. Jeśli dalej się nie udaje, nie otwieraj pliku samodzielnie. Zgłoś wybrane docelowe środowisko uruchomieniowe i treść błędu. |
| Wyszukiwanie w lorebooku zgłasza, że model lokalny nie jest włączony. | Włącz **Use for tracker agents (roleplay)** albo **Use for game scene analysis**, a potem ponów wektoryzację. |
| Baner w trybie Game Mode pokazuje **Local scene helper failed to start**. | Kliknij w banerze **Open Local AI Model**, żeby spróbować ponownie, zmienić model albo wyłączyć lokalną analizę scen. |

Więcej pomocy znajdziesz w przewodniku [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md).

## Powiązane przewodniki

- [Łączenie z dostawcą AI](connecting-to-a-provider.md)
- [Modele decyzyjne](decision-models.md)
- [Podłączanie modelu lokalnego lub samodzielnie hostowanego](local-self-hosted.md)
- [Memory Recall i podsumowania czatu](../agents/memory.md)
- [Rozmowy audio i wideo w trybie Conversation](../conversation/calls.md)
- [Game Mode: pierwsze kroki](../game/getting-started.md)
- [Wyszukiwanie semantyczne w lorebookach](../lorebooks/semantic-search.md)
