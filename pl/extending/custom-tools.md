# Własne narzędzia i wywoływanie funkcji

Własne narzędzie (nazywane też funkcją) pozwala AI wykonać drobną akcję w trakcie czatu. Akcja może zwrócić stały fragment tekstu, odpytać adres internetowy albo uruchomić krótki skrypt na serwerze. Użyj go, gdy chcesz, żeby AI coś sprawdziło albo obliczyło, zamiast zgadywać.

Wywoływanie funkcji oznacza, że AI prosi aplikację o wykonanie akcji, a potem wykorzystuje wynik w odpowiedzi. Aplikacja Marinara Engine ma już wbudowane narzędzia, takie jak rzuty kością, wyszukiwanie w lorebookach i aktualizacje stanu gry. Twoje własne narzędzia działają obok nich. Własne narzędzie nie jest przypięte do karty postaci. Włączasz je dla czatu albo przypinasz do agenta (pomocnika, który działa obok czatu).

> **Uwaga:** Narzędzia wymagają połączenia, które je obsługuje. Połączenia subskrypcyjne Claude i Grok ignorują definicje narzędzi, dlatego panel **Chat settings** (ustawienia czatu) pokazuje dla nich informację i wyłącza kontrolki narzędzi. Polecenia tekstowe i znaczniki kości nadal działają.

## Tworzenie narzędzia

Zanim zaczniesz, otwórz panel **Presets** (presety) z górnego paska. Narzędzia znajdują się w jego zakładce **Tools** (narzędzia). Jeśli otwierasz aplikację Marinara z innego urządzenia, najpierw zapisz sekret administratora w **Settings → Advanced → Server & updates → Admin access** (ustawienia, zaawansowane, serwer i aktualizacje, dostęp administracyjny). Musi on być zgodny z `ADMIN_SECRET` serwera; zobacz przewodnik [Konfiguracja serwera](../CONFIGURATION.md).

Na pierwszą próbę wybierz **Static result** (stały wynik): nie potrzebuje niczego więcej.

<a id="creating-a-tool"></a>

1. Na górnym pasku otwórz **Presets → Tools**.
2. Kliknij **Add** (dodaj). Otwiera się pusty edytor narzędzia.
3. Wpisz nazwę małymi literami w formacie snake_case, np. `check_weather`. Dokładnie tej nazwy AI używa do wywołania narzędzia. Nazwa zaczyna się od małej litery, a dalej zawiera małe litery, cyfry i podkreślenia.
4. Wypełnij pole **Description** (opis). Napisz je jak instrukcję dla AI, bo AI czyta je, żeby zdecydować, kiedy wywołać narzędzie. Przykład: `Get the current weather for a city the user names.`
5. Dodaj parametry, których narzędzie potrzebuje (zobacz [Dodawanie parametrów](#add-parameters)).
6. Wybierz **Execution type** (typ wykonania): **Static result**, **Webhook** albo **Script** (skrypt).
7. Wypełnij pole właściwe dla tego typu (zobacz [Wybór typu wykonania](#choose-an-execution-type)).
8. Kliknij **Save** (zapis). Obok przycisku mignie zielony napis **Saved**.

Zasady dotyczące nazw i opisów:

- Nazwa ma od 1 do 100 znaków. Opis ma od 1 do 500 znaków.
- Dwa narzędzia nie mogą mieć tej samej nazwy, a narzędzie nie może używać nazwy wbudowanej, takiej jak `roll_dice`, `update_game_state`, `set_expression`, `trigger_event`, `search_lorebook`, `web_search`, `web_fetch` czy `update_about_me`. Przy kolizji pojawia się komunikat, np. `"your_name" is a reserved built-in tool name.`
- Jeśli wychodzisz z edytora z niezapisanymi zmianami, pasek oferuje **Keep editing** (dalsza edycja), **Discard** (odrzucenie) i **Save & close** (zapisanie i zamknięcie).

### Zarządzanie narzędziami

U góry zakładki **Tools** są przyciski:

- **Add**, który tworzy narzędzie
- **Import / Export** (import i eksport), który otwiera okno **Import / Export tools** (import i eksport narzędzi)

Pole **Search tools** (szukaj narzędzi) poniżej przeszukuje nazwy i opisy narzędzi. Menu **More actions** (więcej działań, **…**) obok niego zawiera **Select tools** (wybierz narzędzia) i **Export tools to ZIP** (eksport narzędzi do pliku ZIP, wyszarzony, gdy nie masz żadnych narzędzi).

Każde narzędzie na liście pokazuje:

- nazwę, typ, liczbę parametrów i opis;
- przełącznik włącz/wyłącz;
- **Edit tool** (edycja narzędzia) i **Delete tool** (usunięcie narzędzia).

Przeciągnij narzędzie za uchwyt, żeby zmienić kolejność listy. Kolejność służy tylko do wyświetlania. Podczas wyszukiwania nie da się przeciągać narzędzi. Gdy nie ma żadnych narzędzi, lista pokazuje napis **No tools yet**.

### Porządkowanie narzędzi w folderach

1. Kliknij **New folder** (nowy folder) i nazwij folder.
2. Kliknij ikonę folderu w wierszu narzędzia, żeby otworzyć **Move to folder** (przeniesienie do folderu).
3. Wybierz folder. Żeby przenieść narzędzie poza folder, wybierz **No folder (top level)** (bez folderu, poziom główny).

Kliknij nazwę folderu, żeby go rozwinąć lub zwinąć. Wyłącz przełącznik folderu, aby wstrzymać jego narzędzia. Nie są wtedy dostępne dla AI w żadnym czacie i nie można ich wybrać na liście narzędzi czatu ani agenta. Nagłówek pokazuje **Paused** (wstrzymane). Każde narzędzie zachowuje ustawienie własnego przełącznika. Włączone narzędzie we wstrzymanym folderze ma szary przełącznik i etykietę **Paused by folder** (wstrzymane przez folder). Po wznowieniu folderu włączone narzędzia są znów dostępne, a wyłączone pozostają wyłączone. Folder wewnątrz wstrzymanego folderu też jest wstrzymany. Usunięcie folderu przenosi narzędzia do folderu nadrzędnego albo na poziom główny, gdzie działają zgodnie z własnymi przełącznikami. Foldery mogą zawierać inne foldery: zobacz [Foldery w folderach](../characters/library-organization.md#folders-inside-folders).

Gdy są foldery, lista grupuje narzędzia według folderu. Kliknij **Manual order** (kolejność ręczna), żeby zobaczyć pełną listę i przeciągać narzędzia za uchwyty.

### Zmiana kilku narzędzi naraz

1. Otwórz **More actions** (**…**) i wybierz **Select tools**.
2. Zaznacz narzędzia do zmiany albo zaznacz **Select all** (zaznacz wszystko).
3. Kliknij **Enable** (włącz), **Disable** (wyłącz) albo **Move** (przenieś). Zaznaczone narzędzia możesz też wyeksportować lub usunąć.

**Enable** zmienia ustawienia poszczególnych przełączników. Wznów wstrzymany folder, aby jego narzędzia znów były dostępne.

<a id="add-parameters"></a>

## Dodawanie parametrów

Parametry to dane wejściowe, które AI przesyła przy wywołaniu narzędzia. Każdy ma nazwę, typ, znacznik wymagalności i opis.

1. W grupie **Parameters** (parametry) kliknij **Add parameter** (dodanie parametru).
2. Wpisz nazwę, np. `city`.
3. Wybierz typ: `string`, `number`, `boolean`, `array` albo `object`.
4. Włącz **Required** (wymagany), jeśli AI zawsze musi przesłać tę wartość.
5. Napisz opis, który mówi AI, co ta wartość oznacza, np. `The city name to look up, such as Tokyo.`
6. Opcjonalnie: dla parametru typu `string` lub `number` wymień wartości, które AI może przesłać, w polu **Allowed values** (dozwolone wartości). Wpisz je oddzielone przecinkami, np. `celsius, fahrenheit`, i naciśnij Enter. Zostaw pole puste, żeby dopuścić dowolną wartość.

AI widzi tę listę, gdy wywołuje narzędzie. Jeśli prześle inną wartość, Marinara odrzuca wywołanie i informuje AI, które wartości są dozwolone, żeby mogło spróbować ponownie. Wielkość liter ma znaczenie: `Celsius` to nie `celsius`. Żeby usunąć wartość, kliknij **×** obok niej. Zmiana typu czyści listę.

> **Uwaga:** Modele Gemini nie potrafią odczytać listy liczb. Wpisz te liczby także w opisie, żeby AI znało je przed pierwszym wywołaniem.

Kolejne wiersze dodaje przycisk **Add parameter**, a wiersz usuwa jego przycisk z minusem. Wiersz z pustą nazwą znika przy zapisie.

Jeśli AI nigdy nie wywołuje zaimportowanego narzędzia, jego parametry mogą być niepoprawne, a wtedy aplikacja pomija narzędzie bez informowania cię o tym. Usuń parametry i dodaj je ponownie ręcznie.

<a id="choose-an-execution-type"></a>

## Wybór typu wykonania

### Static result

Narzędzie typu **Static result** za każdym razem zwraca ten sam tekst. Nie potrzebuje żadnej zewnętrznej usługi. Na jego kafelku widnieje napis **Returns a fixed string when called.**

Jedyne pole to **Static result**, wieloliniowe pole tekstowe. Jeśli zostawisz je puste, narzędzie zwraca `OK`.

Przykład: narzędzie o nazwie `store_hours` bez parametrów, z takim polem **Static result**:

```text
We are open Monday to Friday, 9am to 5pm. We are closed on weekends.
```

Gdy AI wywoła `store_hours`, otrzymuje ten tekst razem z nazwą narzędzia i przesłanymi argumentami i może podać użytkownikowi twoje godziny otwarcia.

### Webhook

Narzędzie typu **Webhook** wysyła wywołanie pod adres internetowy i zwraca AI odpowiedź tej usługi. Webhook to adres, który przyjmuje dane i odsyła dane z powrotem. Na jego kafelku widnieje napis **Sends a POST request to an external URL.**

Jedyne pole to **Webhook URL** (adres webhooka). Aplikacja wysyła żądanie POST, czyli przesyła dane do usługi internetowej. Treść żądania to JSON, prosty tekstowy format zapisu uporządkowanych danych, o takim kształcie:

```json
{ "tool": "your_tool_name", "arguments": { ... } }
```

Jeśli włączysz **Include hidden chat context** (dołączenie ukrytego kontekstu czatu), treść żądania zawiera też wartość `context`. Usługa odpowiada w formacie JSON albo zwykłym tekstem, a ta odpowiedź wraca do AI.

Adres webhooka często zawiera tajny token, więc po zapisaniu pole **Webhook URL** pokazuje kropki zamiast adresu. Zostaw kropki, żeby zachować zapisany adres, albo zastąp je nowym adresem.

Przykład: narzędzie o nazwie `check_weather` z jednym wymaganym parametrem tekstowym `city` i takim polem **Webhook URL**:

```text
https://api.example.com/weather
```

Gdy AI wywoła je z `city` ustawionym na Tokyo, twoja usługa sprawdza pogodę i odpowiada, a AI wykorzystuje tę odpowiedź w swojej wiadomości.

Limity:

- Odpowiedź ma limit 512 KB.
- Każde wywołanie ma limit czasu. Domyślnie to 60 sekund (`CUSTOM_TOOL_TIMEOUT_MS`).
- Domyślnie dozwolone są tylko adresy `https://`. Adresy prywatne i lokalne, takie jak `localhost` czy adres w sieci domowej, są blokowane, dopóki administrator serwera na nie nie zezwoli. Zobacz przewodnik [Konfiguracja serwera](../CONFIGURATION.md).
- Jeśli wywołanie się nie powiedzie albo przekroczy limit czasu, AI otrzymuje wynik z błędem, a czat toczy się dalej.

Jeśli to nie zadziałało: sprawdź, czy adres zaczyna się od `https://` i czy jest osiągalny. Adres lokalny pozostaje zablokowany, dopóki administrator na niego nie zezwoli. Wolna usługa może przekroczyć limit 60 sekund.

### Script

Narzędzie typu **Script** uruchamia krótki fragment kodu JavaScript na serwerze i zwraca wynik. JavaScript to popularny język programowania. Na jego kafelku widnieje napis **Runs a JavaScript expression server-side.**

Narzędzia skryptowe są domyślnie wyłączone. Jeśli serwer ich nie włączył, kafelek **Script** jest wyszarzony, a pod nim widać komunikat **Script tools are disabled on this server.** (narzędzia skryptowe są wyłączone na tym serwerze). Żeby je włączyć, administrator serwera dopisuje tę linię do pliku `.env` serwera. Zmiana działa po chwili, bez ponownego uruchamiania:

```text
CUSTOM_TOOL_SCRIPT_ENABLED=true
```

Gdy Marinara działa w aplikacji mobilnej na samym telefonie, włącz zamiast tego **Run custom script tools** (uruchamianie własnych narzędzi skryptowych) w **Settings → Advanced → Custom script tools** (ustawienia, zaawansowane, własne narzędzia skryptowe). Zmiana działa od razu.

Jedyne pole to **Script body** (treść skryptu). Skrypt czyta `args` (wartości przesłane przez AI) i musi zwrócić wynik instrukcją `return`. Dostępne są `JSON`, `Math` i `Date`.

Przykład: narzędzie o nazwie `add_numbers` z dwoma wymaganymi parametrami liczbowymi `x` i `y` oraz takim polem **Script body**:

```js
const result = args.x + args.y;
return { sum: result };
```

Gdy AI wywoła je z `x` równym 2 i `y` równym 3, narzędzie zwraca sumę 5. Jeśli skrypt zgłosi błąd, AI otrzymuje wynik z błędem.

Żeby śledzić, co robi skrypt, zapisuj informacje w jego konsoli za pomocą `console.log`, `console.info`, `console.debug`, `console.warn` lub `console.error`:

```js
console.log("Adding", args);
```

AI nigdy nie widzi tych danych. Znajdziesz je w dwóch miejscach:

- W logu serwera, razem z nazwą narzędzia. `console.warn` i `console.error` dają ostrzeżenie, które log domyślnie pokazuje. Pozostałe trzy pojawiają się tylko na poziomie `debug`. Zobacz [Poziomy logowania](../CONFIGURATION.md#logging-levels).
- Przy błędzie na liście **Recent failures** (ostatnie błędy) narzędzia, jeśli wywołanie się nie powiodło. Zobacz [Jak narzędzie sprawdza się w twoich czatach](#see-how-a-tool-does-in-your-chats).

Marinara zachowuje pierwsze 20 wpisów z każdego wywołania i do 512 znaków każdego wpisu, także wtedy, gdy skrypt zgłosi błąd albo osiągnie limit czasu. `args` i `context` mogą zawierać tekst z twojego czatu, więc przejrzyj log, zanim go udostępnisz.

Skrypt uruchamia prawdziwy kod na twoim serwerze, wewnątrz piaskownicy (odgrodzonego obszaru, który ogranicza możliwości kodu):

- Brak dostępu do sieci i do plików.
- Brak dostępu do zmiennych środowiskowych i sekretów serwera.
- Limit czasu. Domyślnie to 60 sekund.

Piaskownica nie jest pełną izolacją na poziomie systemu operacyjnego. Ktoś, kto może tworzyć narzędzia, nadal może napisać skrypt marnujący procesor albo pamięć. Włączaj narzędzia skryptowe tylko na serwerach, którym ufasz, i zachowaj ostrożność przy skryptach napisanych przez inne osoby.

Jeśli to nie zadziałało: gdy kafelek **Script** jest wyszarzony, poproś administratora o ustawienie `CUSTOM_TOOL_SCRIPT_ENABLED=true`. Gdy Marinara działa na telefonie, włącz zamiast tego **Run custom script tools**.

### Dołączanie ukrytego kontekstu czatu

Narzędzia typu **Webhook** i **Script** mogą otrzymywać dodatkowe dane czatu, których AI nie widzi jako danych wejściowych narzędzia. Włącz **Include hidden chat context** w edytorze narzędzia (domyślnie wyłączone). Twoje narzędzie otrzymuje wtedy wartość `context`, która może zawierać:

- tryb czatu;
- nazwę aktywnej persony i nazwy postaci;
- zapisane zmienne czatu;
- w trybie Game mode stan gry.

Dzięki temu narzędzie może dopasować wynik, a AI nie musi przesyłać wszystkich tych danych.

## Włączanie narzędzi w czacie

Samo utworzenie narzędzia nie sprawia, że AI z niego korzysta. Trzeba jeszcze włączyć korzystanie z narzędzi w czacie.

1. Otwórz czat, a potem **Chat settings**.
2. Otwórz sekcję **Function calling** (wywoływanie funkcji, ikona klucza).
3. Włącz **Enable tool use** (zezwolenie na korzystanie z narzędzi). Jego opis brzmi **Allow AI to call functions (dice rolls, game state, etc.)**. W nowym czacie jest domyślnie wyłączony.
4. Sprawdź, czy działa: zadaj AI pytanie, na które odpowiada twoje narzędzie, np. "Jakie są godziny otwarcia sklepu?" w przypadku przykładu `store_hours`. Odpowiedź powinna wykorzystać tekst narzędzia.

Gdy **Enable tool use** jest włączone, a poniżej nic nie dodano, czat może korzystać ze wszystkich globalnie włączonych narzędzi, które obsługuje: z narzędzi wbudowanych oraz z każdego własnego narzędzia, którego przełącznik w zakładce **Tools** jest włączony. Czaty Game wymagają też **Let the GM search lore** (pozwól postaci GM przeszukiwać lorebooki) dla `search_lorebook`.

> **Uwaga:** Niektóre wbudowane narzędzia pozostają wyłączone, nawet przy włączonej opcji **Enable tool use**, dopóki ich nie zaznaczysz. Jednym z nich jest `web_fetch`, które pozwala AI wybrać adres strony do odczytania. Narzędzia Spotify działają tak samo.

Aby ograniczyć czat do wybranego zestawu:

1. Kliknij **Add functions** (dodanie funkcji). Otwiera się okno wyboru z polem wyszukiwania, które dopasowuje tylko nazwy narzędzi.
2. Zaznacz narzędzia, które chcesz. Lista łączy narzędzia wbudowane i własne. Każde zaznaczenie działa od razu.

Po dodaniu choćby jednego narzędzia w tym czacie działają tylko dodane narzędzia. Przycisk **New custom function** (nowa własna funkcja) obok **Add functions** otwiera edytor narzędzia.

Czaty Game mogą używać osobnego połączenia do planowania narzędzi. Jego koszt i działanie opisuje sekcja [Opcjonalne planowanie narzędzi i wyszukiwanie w lorebookach](../game/getting-started.md#optional-tool-planning-and-lore-searches).

Jeśli to nie zadziałało: upewnij się, że **Enable tool use** jest włączone, że narzędzie jest na liście czatu (jeśli dodano konkretne narzędzia) i że przełącznik narzędzia w zakładce **Tools** jest włączony. Jaśniejszy opis w polu **Description** i jaśniejsze opisy parametrów pomagają AI zdecydować, kiedy je wywołać.

## Przypinanie narzędzi do agenta

Narzędzie można też dać agentowi zamiast czatowi.

1. Otwórz panel **Agents** (agenci) i otwórz agenta.
2. Otwórz jego grupę **Tools / Function calling** (narzędzia i wywoływanie funkcji).
3. Włącz narzędzia, z których ten agent może korzystać.

Nadal trzeba włączyć **Enable tool use** w sekcji **Function calling** czatu. Przypomina o tym stopka edytora agenta. Agentów ogólnie opisuje przewodnik [Tworzenie własnych agentów](../agents/custom-agents.md).

<a id="see-how-a-tool-does-in-your-chats"></a>

## Jak narzędzie sprawdza się w twoich czatach

Marinara może zliczać, jak często AI wywołuje każde własne narzędzie i jak często wywołanie się nie udaje. Dzięki temu sprawdzisz, czy to AI przesyła złe wartości, czy zawodzi samo narzędzie.

1. Otwórz **Settings → Advanced → Features** (ustawienia, zaawansowane, funkcje) i włącz **Lorebook and tool stats** (statystyki lorebooków i narzędzi). Przełącznik jest domyślnie wyłączony, a zliczane są tylko wywołania wykonane wtedy, gdy jest włączony.
2. Użyj narzędzia w czacie albo przez agenta.
3. Otwórz **Presets → Tools** i kliknij narzędzie. Grupa **Usage** (użycie) na dole edytora pokazuje **Calls** (wywołania), **Failed calls** (nieudane wywołania) i **Last call** (ostatnie wywołanie).

**Recent failures** to lista pięciu ostatnich błędów, od najnowszego. Przy każdym widać czas i argumenty, czyli wartości przesłane przez AI. Długie argumenty są skracane. Jeśli skrypt zapisał coś w konsoli, zanim wystąpił błąd, kliknij **Console output** (dane wyjściowe konsoli), żeby to przeczytać. Na liście narzędzi obok każdego narzędzia z nieudanymi wywołaniami pojawia się czerwony znacznik.

Błąd zaczynający się od `Invalid arguments` oznacza, że AI przesłało złe wartości, więc narzędzie się nie uruchomiło. Opisz parametry jaśniej albo wyłącz **Required** dla wartości, bez której narzędzie może się obejść. Potem kliknij **Clear stats** (wyczyść statystyki), żeby zacząć liczenie od nowa.

Usunięcie narzędzia usuwa też jego statystyki. Wyeksportowane narzędzie ich nie zawiera.

Do logu serwera także trafia ostrzeżenie o każdym nieudanym wywołaniu, nawet gdy przełącznik jest wyłączony. Ostrzeżenie podaje nazwę narzędzia, jego typ i błąd, ale nigdy adres webhooka. Argumenty pojawiają się w logu tylko na poziomie `debug`. Zobacz [Poziomy logowania](../CONFIGURATION.md#logging-levels).

## Eksport i import narzędzi

- Żeby wyeksportować jedno narzędzie, otwórz je i kliknij **Export tool** (eksport narzędzia). Zapisuje się plik `.json`.
- Żeby wyeksportować wybrane narzędzia, kliknij **Import / Export**, potem **Export** (eksportuj), i zaznacz narzędzia. Żeby wyeksportować wszystkie, otwórz **More actions** (**…**) i wybierz **Export tools to ZIP**.
- Żeby zaimportować, kliknij **Import / Export**, potem **Import** (importuj), i wskaż plik `.json` albo `.zip`. Komunikat podaje, ile narzędzi zaimportowano.

Eksport pomija każdy zapisany **Webhook URL**. Po zaimportowaniu narzędzia typu webhook wpisz jego adres ponownie.

Zaimportowane narzędzia typu Webhook i Script zapisują się zawsze wyłączone, z wyłączonym **Include hidden chat context**, nawet jeśli plik prosi o którekolwiek z tych ustawień. Marinara pokazuje wtedy typ, adres webhooka i uprawnienia, o które prosił plik. Otwórz każde zaimportowane narzędzie, sprawdź je i włącz tylko wtedy, gdy mu ufasz. Narzędzia statyczne zachowują stan włączenia zapisany w pliku importu.

Import pomija każde narzędzie, którego nazwa koliduje z istniejącym lub wbudowanym narzędziem. Pakiety agentów nie zawierają własnych narzędzi: wyeksportuj je i przejrzyj osobno, a potem przypnij je po zaimportowaniu agenta.

## Powiązane przewodniki

- [Tworzenie własnych agentów](../agents/custom-agents.md)
- [Integracja z Home Assistant](../integrations/home-assistant.md)
- [Konfiguracja serwera](../CONFIGURATION.md)
