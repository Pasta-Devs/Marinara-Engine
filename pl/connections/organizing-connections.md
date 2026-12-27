# Porządkowanie połączeń

Ten przewodnik opisuje, jak utrzymać porządek wśród kont i modeli w panelu **Connections** (Połączenia): zwijanie, oznaczanie gwiazdką, przenoszenie, usuwanie, foldery, funkcję Shuffle i eksport. Jak dodać konto, opisuje [Łączenie z dostawcą AI](connecting-to-a-provider.md).

Na komputerze panel **Connections** może unosić się we własnym oknie. Otwiera się na tyle szeroko, żeby obok listy kont pokazać ustawienia modelu, urządzenie albo inną listę modeli. Zobacz [Pływające okno panelu obok twojej pracy](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Lista kont

Zakładka **Accounts** (Konta) panelu wymienia twoje konta. Każde konto pokazuje swój obrazek, nazwę, liczbę modeli i adres. Gdy konto wymaga twojej uwagi, etykieta obok jego nazwy podaje powód: **Off**, **Needs key**, **Low balance** (niskie saldo, mniej niż 1 w walucie konta) albo **No credit left** (brak środków). Gdy Marinara może odczytać saldo konta albo zużycie planu, pokazuje je w oknie **Edit account** (edycja konta), w sekcji **Usage and balance** (zużycie i saldo). Wiersz modelu pokazuje obrazek modelu, jego nazwę i plakietki, takie jak zadanie, które model wykonuje (**Main**, **Agents**, **Images**), **Custom settings** (własne ustawienia), jego cenę albo **Plan** (plan) przy modelach wliczonych w subskrypcję. Modele uruchamiane przez aplikację Marinara na tym urządzeniu znajdują się w zakładce **Built-in** (wbudowane). Zobacz [Konfiguracja modelu wbudowanego](local-model.md).

Kliknij wiersz konta, żeby zwinąć jego modele, i kliknij ponownie, żeby je pokazać. Marinara pamięta, które konta zostały zwinięte.

U góry zakładki **Accounts** przycisk **Add** (Dodaj) otwiera **Add account** (Dodaj konto), a **Import / Export** (import / eksport) otwiera **Import / Export Connections** (import / eksport połączeń; zobacz [Eksport i import](#export-and-import)). Pole wyszukiwania **Search N models** (Szukaj wśród modeli (N)) filtruje listę w trakcie pisania. Przycisk **Sort accounts** (sortowanie kont) obok niego sortuje konta: **Manual order** (Kolejność ręczna; przeciągnij, żeby zmienić kolejność), **A-Z** (A–Z), **Z-A** (Z–A), **Newest** (Najnowsze) albo **Oldest** (Najstarsze). **New Folder** (Nowy folder) dodaje folder (zobacz [Foldery](#folders)).

Menu **More actions** (Więcej działań, trzy kropki) obok pola wyszukiwania ma takie pozycje:

| Pozycja | Co robi |
| --- | --- |
| **Select models** (Wybierz modele) | Pozwala przenieść, wyeksportować albo usunąć kilka modeli naraz. |
| **Export all accounts** (Eksportuj wszystkie konta) | Zobacz [Eksport i import](#export-and-import). |
| **Fold all accounts** (zwinięcie wszystkich kont), **Open all accounts** (rozwinięcie wszystkich kont) | Zwija albo rozwija wszystkie konta. |
| **Group by account** (grupowanie według kont), **Group by folder** (grupowanie według folderów) | Przełącza sposób grupowania modeli. Zobacz [Foldery](#folders). |
| **Show only Off or Needs key** (pokazanie tylko kont wyłączonych lub bez klucza) | Pokazuje tylko konta, które wymagają uwagi. Opcja pojawia się tylko wtedy, gdy któreś konto wymaga uwagi. |
| **Show cost badges** (Pokazuj plakietki kosztów), **Prices, plan badges and balances** (ceny, plakietki planów i salda) | Pokazuje cenę każdego modelu oraz plakietki planów i salda odczytane przez aplikację Marinara z twoich usług. |

Niektóre konta sięgają do modeli kilku twórców, na przykład NanoGPT albo serwer proxy. Ich modele są zgrupowane pod nagłówkami takimi jak **via NanoGPT**.

### Działania na koncie

Kliknij **⋯** w wierszu konta:

| Działanie | Co robi |
| --- | --- |
| **Edit account** (edycja konta) | Otwiera jego ustawienia, w tym **Name** (nazwa), **Address** (adres), **API key** (klucz API) i **Use this account** (używanie tego konta). |
| **Replace key** (zastąpienie klucza) | Pozwala wkleić nowy klucz. Jeśli stary klucz jest też na innych kontach, Marinara pyta, czy zaktualizować również je. |
| **Test** (test) | Sprawdza klucz i pokazuje wynik. |
| **Add model** (dodanie modelu) | Otwiera listę modeli konta. |
| **Select models** (zaznaczanie modeli) | Pozwala przenieść albo usunąć kilka modeli naraz. |
| **Duplicate** (duplikowanie) | Dodaje kopię konta razem z kopiami jego modeli. |
| **Turn off** (wyłączenie) / **Turn on** (włączenie) | Wstrzymuje albo wznawia korzystanie z konta przez aplikację Marinara Engine. |
| **Delete account** (usunięcie konta) | Zobacz niżej. |

Żeby usunąć konto, kliknij **Delete account**. Marinara prosi o potwierdzenie i w sekcji **Used by** (używane przez) wymienia, co korzysta z jego modeli: czaty, agentów, modele i zadania. Kliknij **Delete with its N models** (usunięcie razem z N modelami), żeby usunąć konto i jego modele. Te czaty i zadania będą wtedy potrzebować innego modelu. Jeśli jakiegoś modelu nie da się usunąć, edytor wymienia go pod komunikatem **This account still has models. Remove these first:**. Otwórz każdy z tych modeli i usuń go.

W oknie **Edit account** przycisk **Test account** (test konta) sprawdza klucz, **Usage and balance** (zużycie i saldo) pokazuje zużycie planu, a **More options** (więcej opcji) zawiera **Requests per minute** (żądania na minutę) i **Parallel requests** (żądania równoległe).

### Ikony dostawców

Każde konto pokazuje ikonę swojej usługi. Ikony są dostarczane razem z aplikacją Marinara Engine i nigdy nie są wczytywane z internetu. Konto z własnym adresem pokazuje ikonę znanego serwera lub pośrednika, gdy jego adres albo nazwa zawiera nazwę takiego serwera, na przykład Ollama, LM Studio, KoboldCpp, Bifrost albo LiteLLM. W przeciwnym razie pokazuje pierwszą literę swojej nazwy. Żeby wybrać własną ikonę, kliknij obrazek konta, a potem wybierz logo usługi, prześlij własny obraz albo użyj liter.

<a id="starred-models"></a>

## Modele oznaczone gwiazdką

Gwiazdka oznacza modele, które chcesz szybko znajdować. Modele oznaczone gwiazdką są wymienione w grupie **Starred** (oznaczone gwiazdką) blisko góry każdego selektora modeli: w oknach **Model for** (model dla) w zakładce **Jobs**, w oknie **Model for this chat** (model dla tego czatu) oraz w polach modelu w **Chat Settings** (ustawienia czatu) i w edytorze agenta.

Aby oznaczyć model gwiazdką, kliknij jego gwiazdkę na liście **Add model** konta albo wybierz **Star** (oznaczenie gwiazdką) w menu **⋯** modelu. Przydzielenie modelowi zadania też go zapisuje.

Aby usunąć gwiazdkę, kliknij ją ponownie. Marinara usuwa model i przez kilka sekund pokazuje **Undo** (cofnięcie). Model zostaje, bez gwiazdki, gdy używa go czat, ma rolę w **Jobs**, ma własne ustawienia albo jest ostatnim modelem swojego konta. Komunikat podaje powód.

Aby zmienić kolejność, kliknij **Edit order** (zmień kolejność) obok **Starred** w selektorze modeli i przeciągnij model za uchwyt. Zmieniaj kolejność modeli z różnych kont według uznania. Przy obsłudze klawiaturą ustaw fokus na uchwycie i naciśnij **Alt + Up** lub **Alt + Down**. Na koniec kliknij **Done** (gotowe). Podczas zmiany kolejności kliknięcie modelu go nie wybiera. Kolejność zapisuje się z pozostałymi ustawieniami, więc jest taka sama na każdym urządzeniu. Według niej układa się również własna lista **Starred** konta. Model dodany do ulubionych później trafi na koniec.

## Działania na modelu

Kliknij **⋯** w wierszu modelu:

| Działanie | Co robi |
| --- | --- |
| **Use for…** | Otwiera listę zadań. Kliknij zadanie, aby przypisać je modelowi tak samo jak w zakładce **Jobs**. Znacznik wskazuje przypisane już zadania. |
| **Edit model** (edycja modelu) | Otwiera jego ustawienia. Kliknięcie wiersza modelu działa tak samo. |
| **Move to account…** (przeniesienie do konta) | Przenosi model do innego konta. Model używa wtedy klucza tamtego konta. |
| **Folder** (folder) | Umieszcza model w folderze. |
| **Duplicate** | Tworzy pełną kopię z tymi samymi ustawieniami. |
| **Add to Shuffle** (dodanie do losowania) / **Remove from Shuffle** (usunięcie z losowania) | Zobacz [Funkcja Shuffle](#shuffle). |
| **Change picture** (zmiana obrazka) | Otwiera wybór obrazka. |
| **Remove** (usunięcie) | Usuwa model po potwierdzeniu. Okno potwierdzenia wymienia, co z niego korzysta. |

Gdy przenosisz model, razem z nim przechodzą jego nazwa, obrazek, zadania i czaty, a opcje usługi wracają do ustawień domyślnych.

Na komputerze możesz przeciągnąć wiersz modelu na czat, żeby użyć tego modelu w czacie.

### Okno ustawień modelu (komputer)

Na komputerze ustawienia modelu otwierają się w pływającym oknie, zamiast nad przyciemnionym ekranem. Reszta aplikacji Marinara pozostaje dostępna, gdy jest otwarte.

- Przeciągnij okno za nagłówek i zmieniaj jego rozmiar przy krawędziach. Upuść je przy lewej albo prawej krawędzi ekranu, żeby je tam zadokować, albo przy górnej, żeby wypełniło ekran. Otwiera się tam, gdzie je zostawiono, dla każdego modelu.
- Otwórz model z pływającego okna **Connections**, a okno przeniesie się na pasek boczny na czas otwarcia ustawień. Lista modeli pozostaje widoczna na pasku bocznym, żeby można było przełączać modele.
- Kliknij inny model na liście, żeby pokazać jego ustawienia. Jeśli masz niezapisane zmiany, Marinara najpierw pyta: **Keep editing** (dalsza edycja), **Discard** (odrzucenie) albo **Save & close** (zapisanie i zamknięcie).
- W szerokim oknie ustawienia mieszczą się w dwóch kolumnach, więc jest mniej przewijania.
- **Escape** albo **×** zamyka je. Jeśli okno **Connections** przeniosło się na pasek boczny, wróci do pływającego okna w poprzednim miejscu, a pasek boczny pokaże to, co wcześniej. Na telefonie ustawienia modelu nadal otwierają się jako panel wysuwany od dołu ekranu.

<a id="folders"></a>

## Foldery

Foldery grupują twoje konta i modele, na przykład **RP** i **Work**. Żeby je pokazać, wybierz **Group by folder** w **More actions**.

Żeby włożyć do folderu całe konto, przeciągnij jego kartę na folder albo kliknij **⋯** przy koncie i wybierz **Folder**. Modele konta przenoszą się razem z nim, a modele, które dodasz do niego później, trafiają do tego samego folderu. Do folderu można włożyć też konto, które nie ma jeszcze modeli.

Model może też znajdować się we własnym folderze, osobno od swojego konta. Ten folder pokazuje wtedy drugą kartę konta z samym tym modelem, a selektor modeli czatu też wymienia go tam. Jeśli później przeniesiesz konto, model pozostanie we własnym folderze. Żeby przywrócić go na główną kartę, wybierz dla niego folder konta albo przeciągnij jego kartę na ten folder.

1. Kliknij **⋯** na modelu i wybierz **Folder**.
2. Wybierz folder albo kliknij **New folder…** (nowy folder), wpisz nazwę i kliknij **Create** (utwórz).

Folder może mieć ikonę i kolor. Żeby zmienić nazwę folderu albo go usunąć, otwórz jego menu **⋯**. W tym samym menu są **New subfolder** (nowy podfolder) i **Move folder** (przeniesienie folderu): foldery mogą zawierać inne foldery, zobacz [Foldery w folderach](../characters/library-organization.md#folders-inside-folders). Usunięcie folderu zachowuje jego konta i modele: trafiają do folderu nadrzędnego albo do grupy **Not in a folder** (poza folderem).

<a id="shuffle"></a>

## Funkcja Shuffle

Funkcja Shuffle pozwala czatowi wybierać inny model przy każdej odpowiedzi. Przydaje się, gdy żądania mają się rozkładać na kilka usług albo modeli.

1. Kliknij **⋯** na każdym modelu, który ma trafić do puli, i wybierz **Add to Shuffle**.
2. W czacie otwórz okno **Model for this chat** z pola wiadomości albo **Chat Settings → Connection → Model** (ustawienia czatu, połączenie, model) i wybierz **Shuffle** (losowanie).

Każda odpowiedź losuje wtedy model z twojej puli Shuffle.

<a id="pick-some-models-more-often"></a>

### Częstsze losowanie niektórych modeli

Każdy model w puli ma taką samą szansę, dopóki nie nadasz modelom wag. Wagi przydają się, gdy jeden model ma pisać większość odpowiedzi, a pozostałe mają wnosić różnorodność.

1. Otwórz **Settings → Advanced → Features** (ustawienia, zaawansowane, funkcje) i włącz **Weighted Shuffle** (losowanie ważone).
2. W czacie otwórz okno **Model for this chat** i wybierz **Shuffle**.
3. Wpisz wagę w polu obok każdego modelu w puli, a potem naciśnij <kbd>Enter</kbd> albo kliknij poza polem.

Szansa modelu to jego waga podzielona przez sumę wszystkich wag. Przy wagach 1, 4 i 2 trzy modele piszą średnio 1, 4 i 2 z każdych 7 odpowiedzi. Procent obok każdego pola pokazuje ten udział. Model, który czeka na sprawdzenie albo którego konto jest wyłączone lub wymaga klucza, zamiast procentu pokazuje status **Skipped**, bo funkcja Shuffle go nie losuje. Najedź kursorem na **Skipped**, żeby zobaczyć powód.

Nowy model zaczyna od wagi 1. Waga może być dowolną liczbą od 0,001 do 1 000. Liczba spoza tego zakresu zmienia się na najbliższą granicę, więc 0 staje się 0,001. Udział poniżej 0,1% wyświetla się jako `<0.1%`. Żeby usunąć model z puli, odznacz go. Po wyłączeniu przełącznika **Weighted Shuffle** wagi zostają zachowane, ale nie są używane, a wszystkie modele znów mają taką samą szansę.

Jeśli model wylosowany dla odpowiedzi zawiedzie, a **Main** ma model **If it fails** (jeśli zawiedzie), odpowiedź pisze ten model. Powiadomienie podaje model, który zawiódł, i krótki powód, na przykład "key rejected", "rate limited" albo "not found", wraz z kodem błędu, jeśli usługa go przesłała. Odpowiedź zachowuje małą etykietę **Fallback** (połączenie zapasowe). Dotknij jej albo wskaż ją kursorem, żeby znów zobaczyć tę samą informację.

Wybór w oknie **Model for this chat** zmienia tylko ten czat. Aby zmienić model dla nowych czatów, ustaw **Main** w zakładce **Jobs**.

<a id="export-and-import"></a>

## Eksport i import

Konta da się wyeksportować do pliku jako kopię zapasową albo po to, żeby przenieść je do innej instalacji, a później zaimportować.

> **Ostrzeżenie:** Eksport nigdy nie zawiera kluczy API. Po imporcie otwórz każde konto i wpisz jego klucz jeszcze raz. Nigdy nikomu nie udostępniaj klucza.

- **Eksport jednego modelu:** otwórz go przez **Edit model** i kliknij **Export model** (eksport modelu).
- **Eksport części lub całości:** kliknij **Import / Export**, a potem **Export** (Eksportuj). Zaznacz wybrane modele i kliknij **Export (N)** (Eksportuj (N)). Żeby wyeksportować wszystkie konta naraz, otwórz **More actions** i wybierz **Export all accounts**. Marinara przypomina, że plik nie zawiera kluczy. Kliknij **Export**.
- **Eksport zaznaczonych modeli:** wybierz **Select models** w **More actions**, zaznacz modele, a potem kliknij **Export** na pasku na dole.
- **Import:** kliknij **Import / Export**, a potem **Import** (Importuj). Upuść na okno jeden plik lub kilka plików (`.json`, `.jsonl` albo `.zip`) albo kliknij, żeby je wskazać. Obejmuje to także wyeksportowany plik `marinara-connections.zip`. Każde zaimportowane konto ma pusty klucz, dopóki go nie uzupełnisz.

Jeden model pobiera się jako plik `.connection.json`. Kilka modeli pobiera się razem jako `marinara-connections.zip`. Gwiazdki trafiają do eksportu. Eksport nie zawiera katalogu modeli usługi, więc katalog wczytuje się ponownie przy pierwszym otwarciu modeli konta.

## Powiązane przewodniki

- [Łączenie z dostawcą AI](connecting-to-a-provider.md)
- [Panel **Chat Settings** – przegląd](../chats/chat-settings.md)
