# Łączenie z dostawcą AI

Do czatowania aplikacja Marinara Engine potrzebuje modelu AI. Możesz dodać konto w usłudze AI, wkleić jej klucz API i wybrać model. Klucz API to tajny kod od usługi, dzięki któremu Marinara może korzystać z twojego konta w tej usłudze. Traktuj go jak hasło. Możesz też użyć [modelu wbudowanego](local-model.md), małego modelu, który działa na twoim komputerze bez klucza.

## Dodawanie konta

Zanim zaczniesz, zdobądź klucz API w usłudze, z której chcesz korzystać. Okno **Add account** (dodanie konta) ma dla każdej usługi link **Where do I find my key?** (gdzie znajdę klucz?). Oto strony, które otwiera dla popularnych usług.

- OpenRouter (ma darmowe modele): `openrouter.ai/keys`
- NanoGPT: `nano-gpt.com/api`
- OpenAI: `platform.openai.com/api-keys`
- Anthropic: `console.anthropic.com/settings/keys`
- Google Gemini: `aistudio.google.com/apikey`

Większość usług wymaga rejestracji, a niektóre także doładowania środków, zanim klucz zacznie działać. Inne usługi opisuje przewodnik [Obsługiwani dostawcy AI](providers-reference.md). Żeby użyć modelu na własnym komputerze bez klucza, zobacz [Konfiguracja modelu wbudowanego](local-model.md).

1. Kliknij **Connections** (Połączenia) na górnym pasku. Panel otwiera się po prawej stronie. Jeśli nie masz jeszcze żadnych kont, pyta **Where do your models come from?** (skąd pochodzą twoje modele?) i pokazuje kilka usług. Kliknij usługę, ale nie **Built-in model** (model wbudowany). Okno **Add account** otwiera się na kroku z kluczem. Przejdź do kroku 4.
2. Kliknij **Add** (dodaj). Otwiera się okno **Add account** z jedną listą usług.
3. Kliknij wybraną usługę. Wpisz jej nazwę w polu **Search providers** (wyszukiwanie dostawców) albo użyj filtra **Text** (tekst), **Image** (obraz), **Video** (wideo), **Voice** (głos), **Decision** (decyzje) lub **Music** (muzyka). Kafelki pokazują typy obsługiwane przez każdą usługę.
4. Kliknij **API key** (klucz API) i wklej klucz. Kliknij przycisk z ikoną oka, żeby sprawdzić, czy wkleił się cały.
5. Kliknij **Connect** (połącz). Marinara testuje klucz. Gdy działa, widzisz **Connected** z liczbą znalezionych modeli.
6. Pod **Found in … — use it for:** każdy wiersz to zadanie, np. **Main** lub **Images**. Zaznacz zadania dla znalezionego modelu. Jeśli usługa nie podaje listy modeli, wpisz identyfikator modelu w wierszu. Kliknij **Done** (gotowe). Jeśli chcesz zachować konto bez przypisywania modelu do zadania, kliknij **Skip**.
7. Okno się zamyka. Komunikat wymienia zadania, które konto teraz wykonuje, a po **Skip** podaje liczbę jego modeli. Żeby dodać więcej modeli, kliknij **⋯** na koncie i wybierz **Add model** (dodanie modelu).

Krok 6 wygląda inaczej, gdy otwierasz okno Add z jednego z tych miejsc:

- **Nowy czat:** okno pokazuje modele usługi. Modele **Recommended** (zalecane) są na górze. Kliknij model, żeby go dodać, albo wpisz nazwę w polu **Search or enter model ID…** (wyszukiwanie lub wpisanie identyfikatora modelu). Jeśli nie wiesz, który wybrać, weź jeden z modeli **Recommended**. Możesz to później zmienić. Zostaw zaznaczone **Make … my Main model** (ustaw jako mój model główny): Main to zadanie pisania odpowiedzi w twoich czatach. Gdy masz już model Main, zamiast tego pola pojawia się przycisk **Set … as Main** (ustaw jako model główny). Potem kliknij **Start chatting** (rozpocznij czat).
- **Selektor zadania:** okno pokazuje tę samą listę. Dodaj model i kliknij **Done**. Od tej chwili zadanie go używa. Przy zadaniach **Decision** i **Voice** kliknij najpierw **Test decision** (test decyzji) albo **Test voice** (test głosu). **Done** pojawia się dopiero po udanym teście.

Panel pokazuje twoje konto. **Connected** w kroku 5 już oznacza, że klucz działa. Jeśli nowy model jest twoim modelem Main, rozpocznij czat i wyślij wiadomość: odpowiedź oznacza, że wszystko działa. Jeśli model Main był już wcześniej ustawiony, a w kroku 6 pole **Main** zostało niezaznaczone, nowe czaty nadal go używają. Żeby korzystać z nowego konta, dodaj do niego model (**⋯** → **Add model**), a potem wybierz ten model dla czatu albo zadania (zobacz [Wybór modelu do każdego zadania](#choosing-the-model-for-each-job)).

Jeśli to nie zadziałało:

- **The key was not accepted. Check that you copied all of it.** Wklej klucz jeszcze raz i kliknij **Try again** (ponowna próba). Klucz musi pochodzić z wybranej usługi.
- **The service is busy, or your credit is used up.** Doładuj środki na stronie usługi albo poczekaj i spróbuj ponownie.
- Komunikat **Marinara could not reach** oznacza, że nie udało się połączyć z usługą. Sprawdź połączenie z internetem, a potem kliknij **Try again**.

### Opcjonalne pola konta

Krok z kluczem ma też te pola, większość pod **More options** (więcej opcji). Zostaw je puste, chyba że ich potrzebujesz.

- **Name (optional)** (nazwa, opcjonalnie): nazwa widoczna w panelu. Jeśli zostawisz pole puste, Marinara użyje nazwy usługi. Drugie konto w tej samej usłudze dostaje ostatnie 4 znaki swojego klucza, na przykład `OpenAI · …a1b2`.
- **Address** (adres): miejsce, do którego Marinara wysyła żądania. Gdy pole jest puste, Marinara używa własnego adresu usługi. Wypełnij je tylko dla serwera proxy, pośrednika (gateway) albo serwera, który uruchamiasz samodzielnie. Usługi, w których logujesz się na swoim komputerze, nie pokazują tego pola. Przy usłudze korzystającej z formatu czatu OpenAI działa też pełny adres zakończony na `/chat/completions`. Marinara używa wtedy części adresu przed tym zakończeniem do każdego żądania.
- **Requests per minute** (żądania na minutę): ogranicza liczbę żądań wysyłanych przez aplikację Marinara Engine do tego konta w ciągu minuty. Zostaw pole puste, żeby nie ustawiać limitu. Dozwolone wartości to od 1 do 600.
- **Parallel jobs** (zadania równoległe): ile żądań działa jednocześnie. Jeśli zostawisz pole puste, nie ma limitu. Wyjątkiem jest konto Custom na twoim komputerze lub w sieci domowej (albo oznaczone jako samodzielnie hostowane), które obsługuje wtedy dwa żądania naraz. Dozwolone wartości to od 1 do 16. W oknie **Edit account** (edycja konta) to samo ustawienie nazywa się **Parallel requests** (żądania równoległe). Gdy żądania czekają na wolne miejsce, odpowiedź ma pierwszeństwo przed pracą w tle. Zobacz [Żądania są obsługiwane w kolejności zadań](local-self-hosted.md#requests-go-in-task-order).

Niektóre usługi zamiast klucza używają logowania na twoim komputerze. Mają etykietę **Sign in** (logowanie) i nie mają pola klucza. Zobacz [Połączenia abonamentowe z Claude, ChatGPT i Grok](subscription-clis.md). Serwer na twoim komputerze opisuje przewodnik [Podłączanie modelu lokalnego lub samodzielnie hostowanego](local-self-hosted.md). Po nieudanym teście pojawia się **Continue anyway** (kontynuuj mimo to). Ta opcja zapisuje konto bez zaliczonego testu.

<a id="adding-a-music--sound-effects-account"></a>

### Dodawanie konta muzyki i efektów dźwiękowych

Konto **Music & sound effects** (muzyka i efekty dźwiękowe) komponuje muzykę i efekty dźwiękowe dla trybu Game mode, funkcji **Sound cues** (sygnały dźwiękowe) w trybie Roleplay i agentów takich jak Gacha Forge. Jest niezależne od kont mowy, które czytają wiadomości na głos.

1. W oknie **Add account** kliknij **Music**. Lista pokazuje **ElevenLabs**, **SunoAPI** i **Own music server** (własny serwer muzyki).
2. Kliknij swoją usługę.
3. Wklej jej klucz API. Przy **Own music server** najpierw wpisz **Server address** (adres serwera). Klucz jest wtedy opcjonalny.
4. Kliknij **Connect**. Marinara zapisuje konto bez testowania klucza. Efekty dźwiękowe są włączone. Muzyka jest włączona przy **ElevenLabs** i **Own music server**. Muzyka SunoAPI pozostaje wyłączona, dopóki w następnym kroku nie dodasz jej adresu zwrotnego. Przy **ElevenLabs** okno się zamyka i konto jest gotowe.
5. Przy **SunoAPI** lub **Own music server** otwiera się edytor modelu konta. Przy SunoAPI wpisz adres w polu **SunoAPI music callback URL** (adres zwrotny muzyki SunoAPI) i włącz **Music generation** (generowanie muzyki). Przy własnym serwerze wybierz **Generation API format** (format API generowania) i wpisz ścieżki endpointów. Potem zapisz.

Pierwsze konto Music & sound effects staje się domyślnym kontem, którego używa opcja **Use the default music & sound effects account** (użycie domyślnego konta muzyki i efektów dźwiękowych) w konfiguracji gry. Żeby sprawdzić klucz, otwórz model konta przez **Edit model** (edycja modelu) i kliknij **Generate test music** (wygeneruj muzykę testową). Każdy utwór testowy może być płatny w twojej usłudze. Szczegóły każdej usługi opisuje sekcja [Muzyka i efekty dźwiękowe](providers-reference.md#music--sound-effects).

### Rozpoczynanie czatu bez konta

Jeśli zaczniesz czat, zanim będziesz mieć jakikolwiek model, Marinara najpierw otwiera okno **Add account**. Po kliknięciu **Connect** kliknij model, a potem **Start chatting**.

## Panel Connections

Kontami zarządzasz w panelu **Connections**. U góry ma trzy zakładki:

| Zakładka | Co pokazuje |
| --- | --- |
| **Konta** | Twoje konta, a pod każdym z nich zapisane modele. Zobacz [Porządkowanie połączeń](organizing-connections.md). |
| **Zadania** | Który model wykonuje dane zadanie. Zobacz [Wybór modelu do każdego zadania](#choosing-the-model-for-each-job). Zakładka jest oznaczona, gdy zadanie wymaga uwagi. |
| **Built-in** (wbudowane) | Modele uruchamiane przez aplikację Marinara na tym urządzeniu w sekcji **On this device** (na tym urządzeniu) oraz serwery modeli znalezione na twoim komputerze. Zobacz [Konfiguracja modelu wbudowanego](local-model.md). Na telefonie zakładka pojawia się tylko wtedy, gdy ma coś do pokazania. |

Zakładka **Konta** ma u góry te kontrolki:

- **Dodaj**, który otwiera okno **Dodaj konto**, i **Import / Export** (import i eksport), który otwiera okno **Import / Export connections** (import i eksport połączeń). Zobacz [Eksport i import](organizing-connections.md#export-and-import).
- Pole wyszukiwania **Szukaj wśród modeli (N)**, które filtruje listę w trakcie pisania.
- **Sort accounts** (sortowanie kont), obok pola wyszukiwania, oraz **Więcej działań** (trzy kropki) z opcjami **Select models** (zaznaczenie modeli), **Export all accounts** (eksport wszystkich kont), zwijaniem, grupowaniem i ustawieniami plakietek.
- **Nowy folder**. Zobacz [Foldery](organizing-connections.md#folders).

**Konto** to jeden zapisany klucz, jedno logowanie albo jeden adres dla jednej usługi. Jeśli używasz dwóch kluczy w tej samej usłudze, masz dwa konta. **Model** to jeden model AI zapisany z konta. Każdy zapisany model ma własne ustawienia.

<a id="choosing-the-model-for-each-job"></a>

## Wybór modelu do każdego zadania

Zadanie to coś, co model robi dla ciebie. **Main** (główny) pisze odpowiedzi w twoich czatach, **Agents** (agenci) uruchamia agentów pomocniczych, a inne zadania tworzą obrazy, mówią albo odpowiadają agentom na pytania typu tak lub nie.

Żeby zobaczyć wszystkie zadania, kliknij zakładkę **Zadania** w panelu **Połączenia**. Zadanie podążające za Main używa modelu Main. Zadanie z problemem, na przykład modelem z wyłączonego konta, jest wymienione z własnym modelem i przyciskiem naprawy. Zakładka **Zadania** wymienia je w tej kolejności:

| Część | Co wymienia |
| --- | --- |
| **Main** | Model Main oraz jego model **If it fails** (jeśli zawiedzie), o ile jest ustawiony. |
| **Own model** (własny model) | Zadania z własnym modelem i zadania z problemem do naprawienia. |
| **Follow Main** (podążanie za modelem głównym), **Follow Agents** (podążanie za modelem agentów) | Zadania, które używają modelu Main albo Agents, pokazane jako małe przyciski. |
| **Off** | Zadania, które nie mają jeszcze modelu, pokazane jako małe przyciski. **Pick** (wybierz) oznacza, że twoje konta mają modele do tego zadania. **Add** oznacza, że nie mają żadnego, a **Set up** (konfiguracja) oznacza, że najpierw trzeba coś zainstalować. |

Oprócz Main, agentów i zadań mediów na stronie są **Odczytywanie obrazów** i **Harmonogramy**. **Harmonogramy** to model piszący harmonogramy postaci (zobacz [Harmonogramy](../conversation/schedules.md)); dopóki nie ma własnego modelu, korzysta z modelu czatu, a następnie z Main. Każde zadanie występuje na stronie tylko raz. Kliknij zakładkę **Konta**, żeby wrócić do listy.

Żeby zmienić model zadania, kliknij jego wiersz albo przycisk. Otwiera się okno **Model for** (model dla) tego zadania, z wyjątkiem trzech wierszy. **Decision** i **Embeddings** (embeddingi) otwierają własne kontrolki (zobacz [Modele decyzyjne](decision-models.md) i [Obsługiwani dostawcy AI](providers-reference.md#embeddings)). **Dictation** (dyktowanie, zamiana mowy na tekst) otwiera konfigurację mowy. Wiersze **Main**, **Agents**, **Decision**, **Voice**, **Dictation** i **Image reading** (odczytywanie obrazów) mają też ikonę suwaków otwierającą okno ustawień. Okno ustawień **Odczytywanie obrazów** zawiera instrukcje, które Marinara wysyła do modelu (zobacz [Opisywanie obrazów](../prompts/generation-parameters.md#what-the-reading-model-is-asked)). Wybór modelu w **Voice** włącza syntezę mowy.

W oknie **Model for**:

1. Przejrzyj listę.
2. Kliknij model. Lista pokazuje model wykonujący zadanie w grupie **Now** (teraz), potem twoje modele z grupy **Starred** (oznaczone gwiazdką), a potem zapisane modele według kont. Kliknij konto, żeby zobaczyć jego modele. Wpisz tekst w polu **Search all models or paste a model ID** (przeszukiwanie wszystkich modeli lub wklejenie identyfikatora modelu), żeby przeszukać naraz wszystkie konta. Nie trzeba wcześniej zapisywać modelu.

**If it fails** (jeśli zawiedzie) u góry okna wybiera drugi model, który odpowiada, gdy pierwszy zawiedzie. Na dole w menu **More actions** znajdziesz **Add account**, które otwiera okno dodawania konta.

### Gdy funkcja potrzebuje modelu

Funkcja, która nie może działać bez określonego rodzaju modelu, pokazuje etykietę **Needs an image model** (potrzebny model obrazów) albo analogiczną dla wideo, dźwięku, decyzji lub czatu. Widać ją na karcie agenta w panelu **Agents** (agenci), w **Chat settings** (ustawienia czatu), w edytorze agenta oraz w oknach obrazów i wideo. Kliknij **Set up** (konfiguracja) obok niej, a potem wybierz model albo otwórz **More actions** na dole i kliknij **Add account**. Etykieta znika, gdy zadanie ma już model.

## Testowanie konta

**Connect** już testuje klucz. Żeby przetestować go ponownie później, otwórz menu **⋯** konta w panelu i kliknij **Test** (test). Edytor konta (**Edit account**) ma przycisk **Test account** (test konta), który sprawdza klucz i adres w takiej postaci, w jakiej zostały wpisane, jeszcze przed zapisem.

<a id="choosing-a-model-for-one-chat"></a>

## Wybór modelu dla jednego czatu

Nowy czat używa twojego modelu **Main**. Żeby dać jednemu czatowi inny model, kliknij przycisk modelu w polu wiadomości (ikona linku z nazwą bieżącego modelu) albo użyj pola **Model** (model) w **Chat settings → Connection** (ustawienia czatu, połączenie). Oba otwierają okno **Model for this chat** (model dla tego czatu):

- **Now** pokazuje model używany w czacie. Obok pełnej nazwy modelu widzisz jego zadania, takie jak **Main**, a pod nazwą jego konto. Sekcja **Teraz** pozostaje widoczna, gdy otworzysz konto lub listę **Starred**. Na telefonie okno wyboru otwarte z panelu **Chat settings** ukrywa **Now**, gdy ekran jest niski, tekst jest duży lub klawiatura jest otwarta, żeby zmieściło się więcej modeli. Bieżący model jest nadal oznaczony na liście.
- **Starred** wymienia modele oznaczone gwiazdką, a **Recent** (ostatnie) modele ostatnio wybrane na tym urządzeniu. Przycisk **Edit order** (zmień kolejność) ustawia kolejność listy **Starred**. Zobacz [Modele oznaczone gwiazdką](organizing-connections.md#starred-models).
- **Search models or paste an ID…** (wyszukiwanie modeli lub wklejenie identyfikatora) przeszukuje wszystkie konta. Po otwarciu konta przeszukuje tylko to konto. Kliknij **Search all accounts** (przeszukaj wszystkie konta), aby przeszukać pozostałe.
- Kliknij konto, żeby zobaczyć jego modele: najpierw **Starred**, potem **Saved** (zapisane), czyli twoje zapisane modele z własnymi ustawieniami, a na końcu pozostałe. Długa lista jest na początku zwinięta pod przyciskiem **Browse all N models** (przeglądanie wszystkich N modeli). Kliknij go, żeby pokazać wszystkie modele.
- Lista kont stosuje ustawienie **Group by account** (grupowanie według kont) lub **Group by folder** (grupowanie według folderów). Przy grupowaniu według folderów każde konto znajduje się w swoim folderze.
- Selektor otwiera się w miejscu ostatnio używanym na tym urządzeniu: na liście **Starred**, na koncie lub w folderze.
- Na długiej liście przyciski takie jak **Claude**, **GPT** i **DeepSeek** pokazują naraz tylko jedną rodzinę modeli. **All** (wszystkie) znów pokazuje wszystkie modele. Pole wyszukiwania nie uwzględnia tych przycisków.
- W dolnym wierszu są **Follow Main**, **Shuffle** (losowanie) i **More actions**. **Follow Main** usuwa własny wybór czatu i wygląda na wciśnięty, gdy czat używa modelu Main. **Shuffle** losuje model z puli. W menu **More actions** są **Add account** i ustawienia widoku z menu **⋯** panelu Connections: **Show cost badges** (pokazanie plakietek kosztów), **Prices, plan badges and balances** (ceny, plakietki planów i salda), a gdy widzisz listę kont, także **Group by account** i **Group by folder**. Zmiany w tym menu dotyczą również panelu.

Wybór zmienia tylko ten czat. Komunikat po wyborze proponuje **Make it my Main model** (ustaw jako mój model główny) i **Undo** (cofnięcie). Aby wyłączyć ten komunikat, otwórz **Connections → Jobs**, kliknij przycisk ustawień przy **Main** i wyłącz **Show model switch notice** (pokazuj powiadomienie o zmianie modelu). W trybie Game mode pole ma etykietę **Game Master model** (model mistrza gry).

## Częste błędy

Jeśli test albo wiadomość się nie uda, sprawdź najpierw te rzeczy:

- Zły lub wygasły klucz. Kliknij **⋯** na koncie, wybierz **Replace key** (zastąpienie klucza) i wklej klucz jeszcze raz. Konto bez klucza pokazuje **Needs key**.
- Wyłączone konto. Pokazuje **Off**. Kliknij **Turn on** (włączenie) w jego menu **⋯**.
- Klucz z innej usługi. Każda usługa wymaga własnego klucza.
- Zablokowany adres w polu **Address**. Zostaw pole puste, żeby użyć adresu samej usługi.

Więcej sposobów naprawy znajdziesz w przewodniku [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md).

## Powiązane przewodniki

- [Porządkowanie połączeń](organizing-connections.md)
- [Obsługiwani dostawcy AI](providers-reference.md)
- [Połączenia abonamentowe z Claude, ChatGPT i Grok](subscription-clis.md)
- [Podłączanie modelu lokalnego lub samodzielnie hostowanego](local-self-hosted.md)
