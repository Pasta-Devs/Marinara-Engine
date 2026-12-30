# Tworzenie własnych agentów

Własny agent to pomocnik, którego piszesz samodzielnie: ustalasz jego instrukcje, to, kiedy działa, i to, co może zmieniać. Zbuduj go, gdy żaden [agent do pobrania](built-in-agents.md) nie robi tego, czego potrzebujesz. Jeśli któryś z zainstalowanych agentów jest blisko celu, najedź na jego kafelek w panelu **Agents** (Agenci) i kliknij **Copy agent** (kopiowanie agenta), żeby dostać kopię, którą da się edytować.

Zanim zaczniesz: przeczytaj przewodnik [Agenci: pomocnicy AI w czatach](agents-overview.md). Zbudowanie agenta nie uruchamia go. Do czatu dodaje się go dopiero potem. Własni agenci działają w każdym trybie czatu.

## Tworzenie własnego agenta

1. Otwórz panel **Agents**.
2. Kliknij **Add** (dodaj, ikona plusa) u góry. Otwiera się pełnoekranowy edytor agenta.
3. Wpisz nazwę w polu tytułu, na przykład `Weather Reporter`.
4. Uzupełnij pola **Description** (opis) i **Author** (autor).
5. Wybierz fazę w sekcji **Pipeline phase** (faza potoku). Szczegóły: [Pipeline phase](#pipeline-phase).
6. Włącz potrzebne uprawnienia w sekcji **Custom agent abilities** (uprawnienia własnego agenta).
7. Wybierz w sekcji **Result type** (typ wyniku) typ pasujący do tego, co agent wytwarza. Jeśli nie masz pewności, wybierz **Context injection**. Nie wymaga on żadnego uprawnienia ani ścisłego formatu wyniku.
8. Napisz instrukcje agenta w sekcji **Prompt template** (szablon promptu).
9. Kliknij **Save** (zapis) na górnym pasku. Pojawia się zielona plakietka **Saved**.

Agent pojawia się teraz w sekcji **Custom agents** (agenci własni) panelu **Agents**. Żeby go użyć, otwórz czat, przejdź do **Chat settings** (ustawienia czatu), włącz **Enable agents** (włączenie agentów) i dodaj agenta z sekcji **Custom agents**.

## Pipeline phase

**Pipeline phase** ustala, kiedy agent się uruchamia.

- **Pre-generation**: przed odpowiedzią. Może dodać kontekst albo zmienić prompt.
- **Parallel**: równocześnie z odpowiedzią. Nie widzi gotowej odpowiedzi.
- **Post-processing**: po odpowiedzi. Może przeczytać odpowiedź, a przy części typów wyniku także ją edytować.

Niektóre typy wyniku wymuszają fazę. **Text rewrite** przełącza ją na **Post-processing**. **Prompt patch** i **Character activity** przełączają ją na **Pre-generation**.

Agenci w fazie Post-processing dostają też sekcję **Turn data access** (dostęp do danych tury) z dwoma przełącznikami: **Pre-generation injections** i **Parallel agent results**. Włącz je, żeby agent mógł czytać to, co inni agenci wytworzyli w tej samej turze.

## Custom agent abilities

Uprawnienia to możliwości, które włącza się samodzielnie. Każde z nich pozostaje zablokowane, dopóki nie włączysz jego przełącznika.

- **Create lorebooks** (Tworzenie lorebooków): tworzy nowy lorebook agenta, gdy jego wynik z wiedzą o świecie nie ma wskazanego celu.
- **Edit lorebooks** (Edycja lorebooków): zapisuje wpisy w lorebooku albo zwraca wyniki aktualizujące lorebook.
- **Edit chat messages** (Edycja wiadomości czatu): zastępuje wygenerowany tekst wiadomości albo dopisuje do niego propozycje dalszego ciągu.
- **Edit trackers** (Edycja trackerów): aktualizuje stan trackera gry, postaci, persony lub trackera własnego.
- **Change frontend styling** (Zmiana stylu interfejsu): nakłada tymczasowy styl wizualny na czas generowania.
- **Change chat backgrounds** (Zmiana tła czatu): zmienia i zapisuje tło czatu.
- **Change character sprites** (Zmiana sprite'ów postaci): zmienia wyrazy twarzy postaci i persony pokazywane na czacie.
- **Control media playback** (Sterowanie odtwarzaniem multimediów): steruje usługą Spotify, serwisem YouTube albo muzyką lokalną.
- **Control haptic devices** (Sterowanie urządzeniami haptycznymi): wysyła ograniczone komendy do podłączonego urządzenia haptycznego.
- **Edit about me details** (Edycja informacji About me): zmienia tekst About me przypisany do konkretnego czatu. Zmiany w publicznej karcie nadal wymagają twojej zgody.
- **Trigger image generation** (Uruchamianie generowania obrazów): wysyła prompt obrazu do generatora obrazów.
- **Access vectors and embeddings** (Dostęp do wektorów i embeddingów): korzysta z kontekstu wektorowego. Wektory pozwalają aplikacji Marinara wyszukiwać tekst według znaczenia.
- **Edit the main prompt** (Edycja głównego promptu): edytuje prompt wysyłany do głównego modelu.
- **Create character cards** (Tworzenie kart postaci): proponuje nową kartę postaci. Zapisuje się ona dopiero po tym, jak ją przejrzysz i zaakceptujesz.
- **Choose active chat characters** (Wybór aktywnych postaci czatu): wybiera, które dołączone postacie są włączone w bieżącej odpowiedzi w trybie Conversation lub Roleplay.

Po włączeniu **Edit lorebooks** pojawia się sekcja **Lorebook writer**. Włącz w niej **Allow lorebook entry writes** i wskaż jeden lorebook w polu **Target lorebook**. Agent może pisać tylko do tego lorebooka.

## Result type

**Result type** mówi aplikacji Marinara, jak odczytać odpowiedź agenta. Większość typów oczekuje formatu JSON, czyli formatu tekstowego zapisywanego za pomocą nawiasów klamrowych i cudzysłowów. Typ pozostaje wyszarzony, dopóki nie włączysz uprawnienia, którego potrzebuje.

Typy, które nie wymagają żadnego uprawnienia:

- **Context injection**: dodaje tekst przed generowaniem albo zapisuje notatkę po nim. Od niego najłatwiej zacząć.

Typy wymagające uprawnienia **Edit chat messages**:

- **Text rewrite**: zastępuje tekst wiadomości po odpowiedzi.
- **Interactive choices**: dopisuje do wiadomości propozycje dalszego ciągu.

Typy wymagające uprawnienia **Edit trackers** (dokładny format opisuje sekcja [Co może zwrócić agent śledzący](#what-a-tracker-agent-may-return)):

- **Character Tracker**: aktualizuje postacie obecne w scenie.
- **Persona Stats**: aktualizuje paski stanu i wiersz stanu twojej persony.
- **Custom Tracker**: aktualizuje pola twojego własnego trackera, przez same zmiany albo jako całą nową listę.
- **Inventory Tracker**: aktualizuje waluty, założone wyposażenie i noszone przedmioty.
- **Game state**: aktualizuje dane gry w rodzaju stanu świata.

Pozostałe typy, każdy z własnym uprawnieniem:

- **Lorebook update** (Edit lorebooks albo Create lorebooks): tworzy lub aktualizuje wpisy w lorebooku.
- **Image prompt** (Trigger image generation): prosi generator obrazów o narysowanie sceny.
- **Prompt patch** (Edit the main prompt): dodaje sekcje promptu, wstawia je na początku albo je zastępuje.
- **Frontend style** (Change frontend styling): nakłada tymczasowy efekt stylu.
- **Background change** (Change chat backgrounds): wybiera i zapisuje jedno z dostępnych teł.
- **Sprite change** (Change character sprites): zmienia wyrazy twarzy pokazywane na czacie.
- **Spotify control**, **YouTube control**, **Local music control** (Control media playback): sterują odtwarzaniem.
- **Haptic command** (Control haptic devices): wysyła ograniczoną komendę do urządzenia haptycznego.
- **About me update** (Edit about me details): aktualizuje tekst About me przypisany do czatu i proponuje zmiany publiczne.
- **Character card creation** (Create character cards): proponuje jedną edytowalną kartę postaci do twojego zatwierdzenia.
- **Character activity** (Choose active chat characters): wybiera karty postaci używane w bieżącej odpowiedzi. Działa przed odpowiedzią i musi wybrać co najmniej jedną dołączoną postać.

<a id="what-a-tracker-agent-may-return"></a>

### Co może zwrócić agent śledzący

Agent, który edytuje tracker, może zwrócić tylko to, co się zmieniło, albo całą nową listę. Same zmiany są krótsze, a agent nie usunie pola przez jego pominięcie. Przykłady dotyczą typu **Custom Tracker**. Punktem wyjścia są trzy pola: `Coins` ma wartość 12, `Torches` ma wartość 3, a `Reputation` jest neutralna.

Aby zwrócić zmiany, umieść zmienione i nowe pola w `updates`, a nazwy pól do usunięcia w `removed`. Można użyć jednego bez drugiego. Ta odpowiedź zmienia `Coins`, dodaje `Rations`, usuwa `Torches` i zostawia `Reputation` bez zmian:

```json
{
  "fields": {
    "updates": [
      { "name": "Coins", "value": "10" },
      { "name": "Rations", "value": "4" }
    ],
    "removed": ["Torches"]
  }
}
```

Krótka forma pomija `fields` i działa tak samo:

```json
{
  "updates": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ],
  "removed": ["Torches"]
}
```

Aby zastąpić wszystkie pola, zwróć listę. Po tej odpowiedzi zostają tylko `Coins` i `Rations`. Pusta lista usuwa wszystkie pola:

```json
{
  "fields": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ]
}
```

Gdy nic się nie zmieniło, agent może zwrócić `{}`.

- **Nazwy**: Marinara znajduje pole po nazwie. Wielkość liter i dodatkowe spacje nie mają znaczenia. Pole bez nazwy jest ignorowane. Cała lista zapisuje każdą nazwę tak, jak podaje ją agent, z wyjątkiem pola z blokadą, więc wymagaj dokładnych nazw.
- **Wartości**: zapisuj tekst w cudzysłowie. Liczba działa z cudzysłowem albo bez: Marinara zapisuje `10` jako tekst `"10"`.
- **Blokady**: [zablokowana](../roleplay/hud-and-trackers.md#lock-mode) wartość zostaje bez zmian. Nie usuwa jej ani `removed`, ani lista bez tego pola. Dotyczy to wszystkich typów wyniku dla trackerów.
- **Faza**: wybierz **Parallel** albo **Post-processing**. Marinara nie zapisuje wyniku dla trackera od agenta w fazie **Pre-generation**, a edytor pokazuje uwagę, gdy połączysz jedno z drugim.
- **Gdzie to widać**: w trybie Roleplay to, co zapisuje agent, pojawia się na [pasku HUD](../roleplay/hud-and-trackers.md#the-hud-widgets) i trafia do głównego promptu. Odpowiedni tracker do pobrania nie jest do tego potrzebny. Wartości możesz tam edytować i blokować. W przypadku **Persona Stats** o tym, co widać, decydują przełączniki **Persona fields** samego agenta, dopóki agent do pobrania **Persona Stats** jest wyłączony.

Pozostałe typy działają tak samo, z tymi różnicami:

- **Character Tracker**: klucz to `presentCharacters`. Marinara znajduje postać po `characterId`, a gdy agent nie poda ID, po `name`. Szczegóły pominięte w `updates` zostają. Cała lista usuwa postacie, które pomija. Przy pozostałych zachowuje tylko podane szczegóły oraz własne pola i statystyki. Pusta lista niczego nie zmienia.
- **Persona Stats**: klucze to `stats` dla pasków stanu i `status` dla wiersza stanu. Agent może zmienić tylko wartość pasków, które ma twoja persona. Lista działa jak `updates`, więc pominięte paski zostają. Nowe paski i `removed` są ignorowane. Wartość powyżej maksimum paska jest obniżana do tego maksimum, a wartość poniżej jego minimum (0, jeśli karta persony nie ustawia innego) jest do niego podnoszona. Klucze `pools`, `outfit` i `customFields` działają, gdy ich przełączniki w sekcji **Persona fields** (pola persony) są włączone.
- **Inventory Tracker**: klucze to `currencies`, `equipped` i `inventory`. Każdy przyjmuje zmiany albo całą listę, a pominięty klucz zachowuje swoje przedmioty. Przedmiot dodany do `equipped` znika z `inventory`. Krótka forma działa tylko dla przedmiotów, które już są w trackerze. Wystarczy jeden przedmiot bez nazwy albo z `qty` poniżej 1, żeby Marinara odrzuciła całą odpowiedź.
- **Game state**: klucze to `date`, `time`, `location`, `weather`, `temperature` i `worldCustomFields`. Klucz pominięty albo z wartością `null` zostaje bez zmian. W `worldCustomFields` lista zachowuje pola, które pomija, więc pole usuwa tylko `removed`. Krótka forma nic tu nie robi.

### Odczyt bieżących wartości przez agenta śledzącego

Nowy własny agent nie widzi trackerów. W sekcji **Context sources** (źródła kontekstu) ustaw **Tracker data** (dane trackerów) na **All** (wszystkie) albo na **Pick** (wybierz) i zaznacz sekcje, na przykład **Custom fields** (własne pola). Agent dostaje wtedy wartości sprzed odpowiedzi jako JSON w `<current_game_state>`. Przy zaznaczonej sekcji **Custom fields** wygląda to tak:

```json
{
  "playerStats": {
    "customTrackerFields": [
      { "name": "Coins", "value": "12" },
      { "name": "Torches", "value": "3" }
    ]
  },
  "fieldLocks": { "player.custom.name:Torches.value": true }
}
```

`fieldLocks` wymienia zablokowane wartości. Tych nazw można użyć w **Prompt template**, na przykład: "Zaktualizuj pola w `customTrackerFields`, które się zmieniły. Użyj ich dokładnych nazw."

### Ustawienia agentów obrazowych w czacie

Agent z uprawnieniem **Trigger image generation** dostaje dwie dodatkowe kontrolki w **Chat settings → Agents → Custom agents**.

- **Image model** (model obrazów): zastępuje połączenie obrazowe tego agenta tylko w tym czacie. Zostaw **Agent default** (ustawienie domyślne agenta), żeby zachować własne ustawienie agenta. Ustawienie **Image style** (styl obrazu) czatu dotyczy też obrazów własnych agentów.
- **Camera button** (przycisk aparatu): od razu tworzy obraz, bez czekania na słowa kluczowe, które aktywują agenta. Jeśli szablon agenta odmówi napisania promptu, zamiast obrazu pojawi się powiadomienie o błędzie.

## Activation keywords

Domyślnie agent działa w swoim zwykłym rytmie (czyli tak często, jak zwykle się uruchamia). Sekcja **Activation keywords** (słowa wyzwalające) pozwala go pomijać, dopóki scena nie jest istotna, co oszczędza tokeny.

1. W sekcji **Activation keywords** wpisz jedno słowo kluczowe lub wyrażenie w każdej linii, na przykład `tavern` albo `secret door`.
2. W polu **Scan depth** (głębokość skanowania) ustaw liczbę ostatnich wiadomości do przeszukania. Domyślnie jest to 5, a maksymalnie 200.

Agent uruchamia się wtedy tylko, gdy w tych wiadomościach pojawi się słowo kluczowe. Zostaw pole puste, żeby wyłączyć filtr. Częstotliwość i ewentualne pytanie aktywacyjne nadal obowiązują.

Agenci do pobrania mają tę samą sekcję. Zobacz [Słowa kluczowe i pytania aktywacyjne](built-in-agents.md#activation-keywords-and-questions).

## Podłączanie narzędzi

Agent może wywoływać narzędzia: funkcje, które AI uruchamia, żeby coś pobrać lub zmienić, a potem odczytuje ich wynik. Nazywa się to też wywoływaniem funkcji (function calling).

1. W edytorze agenta otwórz **Tools / Function calling** (narzędzia i wywoływanie funkcji) i włącz każde narzędzie, którego chcesz używać. Na liście są narzędzia wbudowane i twoje własne. Jak zbudować własne, opisuje przewodnik [Własne narzędzia](../extending/custom-tools.md).
2. W **Chat settings** otwórz **Function calling** (wywoływanie funkcji) i włącz **Enable tool use** (zezwolenie na korzystanie z narzędzi). Bez tego narzędzia agenta pozostają wyłączone.

Zaimportowani agenci nigdy nie dostają dostępu do narzędzi. Przejrzyj zaimportowanego agenta, a potem samodzielnie wybierz jego narzędzia.

Agent dostaje najwyżej 16 rund wywołań narzędzi w jednym przebiegu (mniej, jeśli `MAX_TOOL_ROUNDS` na serwerze ma niższą wartość), a potem odpowiada na podstawie tego, co ma. Model, który wywołuje jedno narzędzie naraz, zużywa rundę na każde wywołanie, więc agent zapisujący wiele wpisów powinien wykonywać kilka wywołań w jednej odpowiedzi. Przebieg wstecznego uzupełniania lorebooka dostaje do 64 rund.

## Nazwane warianty promptu

Agent może mieć kilka wariantów promptu, dzięki czemu każdy czat może wybrać jeden z nich bez edytowania agenta.

1. W sekcji **Prompt template** znajdź **Named prompt options** (nazwane warianty promptu).
2. Kliknij **Add option** (dodanie opcji).
3. Nadaj wariantowi nazwę i krótki opis, a potem napisz jego pełny prompt.

Gdy ktoś doda agenta do czatu, lista rozwijana **Prompt mode** (tryb promptu) pokazuje twoje warianty. Jeśli nie dodasz żadnych wariantów, dostępny jest tylko prompt domyślny.

<a id="other-settings"></a>

## Inne ustawienia

- **Model override** (zastąpienie modelu): używa dla tego agenta innego modelu, na przykład tańszego. Zostaw puste, żeby agent korzystał z modelu przypisanego do zadania **Agents** albo, gdy go nie ma, z modelu czatu. Agent wysyła parametry generowania zapisane w tym połączeniu. Zobacz [Parametry agentów](../prompts/generation-parameters.md#parameters-for-agents).
- **Agent budget** (budżet agenta): **Context size** (rozmiar kontekstu) to liczba ostatnich wiadomości, które agent czyta (domyślnie 5). Każdą wiadomość czyta w całości. Jeśli nie wszystkie mieszczą się w kontekście modelu, najpierw pomijane są najstarsze. **Max output tokens** (maksymalna liczba tokenów wyniku) to liczba tokenów zarezerwowanych na odpowiedź agenta (domyślnie 4096, od 128 do 32768).
- **Add as prompt section** (dodanie jako sekcji promptu): udostępnia najnowszy wynik agenta jako sekcję, którą da się umieścić w presecie promptu.
- **Źródła kontekstu**: co agent czyta poza swoimi instrukcjami. **Postacie** i **Persona** mają po trzy opcje: **Wyłączone**, **Full card** (pełna karta) lub **Public face** (publiczny wizerunek). **Public face** wysyła tylko imię i pole **Public face** z karty. Jeśli to pole jest puste, wysyłane jest tylko imię. Jak je napisać, opisuje [Osobowość i historia](../characters/creating-and-editing-characters.md#personality--story). Gdy kilku agentów współdzieli jedno żądanie, każde źródło korzysta z najszerszej spośród wybranych opcji: najpierw **Full card**, potem **Public face**, a na końcu **Wyłączone**.
- **Poprzedni wynik** (w sekcji **Źródła kontekstu**): agent czyta swój ostatni pomyślnie wygenerowany wynik. Przy włączonej opcji **Wynik z kontekstem JSON** zwróć `{"text":"main prompt content","agent-context":"private continuation context"}`. Do głównego promptu trafia tylko `text`. **Hide output as spoilers** (ukrywanie wyników jako spoilerów) pozostawia zapisane wyniki zwinięte. Przy regenerowaniu pomijana jest zastępowana tura, a usunięte wiadomości i nieaktywne swipe'y nie mogą dostarczać kontekstu.

W **Prompt template** działają makra, takie jak `{{user}}` i `{{char}}`. Zobacz [Makra](../prompts/macros.md).

## Przykład krok po kroku

Ten agent przepisuje każdą odpowiedź na brytyjską odmianę angielskiego.

1. Nazwij go `British English Editor`.
2. W sekcji **Custom agent abilities** włącz **Edit chat messages**.
3. W sekcji **Result type** wybierz **Text rewrite**. Faza przełącza się na **Post-processing**.
4. Wklej to do **Prompt template**:

   ```text
   You are a copy editor. Rewrite the latest reply into British English.
   Change spelling and vocabulary only. Do not change the meaning, tone, or events.
   Return JSON with an "editedText" field holding the full rewritten reply,
   and a "changes" array of short notes describing what you changed.
   ```

5. Kliknij **Save**.
6. Otwórz czat w trybie Roleplay, włącz **Enable agents** w **Chat settings** i dodaj agenta z sekcji **Custom agents**.

Po każdej odpowiedzi agent zwraca JSON w takiej postaci:

```json
{"editedText":"The colour of the harbour caught her eye.","changes":[{"description":"color to colour, harbor to harbour"}]}
```

Marinara zastępuje odpowiedź tekstem z `editedText`. Notatki z `changes` są widoczne jako krótkie podsumowanie.

<a id="import-and-export-agents"></a>

## Import i eksport agentów

Żeby wyeksportować jednego agenta, kliknij **Export agent** (eksport agenta, ikona wgrywania) na górnym pasku edytora. Plik zawiera prompt i ustawienia agenta, ale nigdy definicji własnych narzędzi. Żeby wyeksportować kilku, użyj **Select agents** (zaznaczanie agentów) w menu **⋯** panelu **Agents**, zaznacz ich i wyeksportuj.

Import z zewnątrz jest domyślnie zablokowany.

1. Otwórz **Settings → Advanced → Danger zone** (ustawienia, zaawansowane, strefa zagrożenia) i włącz **Allow custom agent imports** (zezwolenie na import własnych agentów). Zmiana w pliku `.env` nie jest potrzebna.
2. W panelu **Agents** kliknij **Import / Export** (import / eksport), potem **Import** (import), i wybierz pliki agentów albo folder. Jeśli chcesz zamiast tego synchronizować agentów z repozytorium, zobacz [Dodawanie własnego repozytorium agentów](agent-repositories.md#add-a-custom-agent-repository).
3. Przejrzyj listę uprawnień, którą pokazuje Marinara. Zatwierdź tylko to, czego agent potrzebuje. Niezaznaczone uprawnienia pozostają zablokowane.

Ta blokada dotyczy tylko agentów z plików, folderów lub własnych repozytoriów. Agenci utworzeni przez ciebie i oficjalni agenci z katalogu **Agent organizer** (organizowanie agentów) działają normalnie. Każdy zaimportowany plik dostaje nową, własną tożsamość, więc nie może zastąpić oficjalnego agenta.

Dla bezpieczeństwa Marinara pomija dołączone funkcje, czyści wybór narzędzi, oczyszcza tymczasowy kod CSS i sprawdza zatwierdzone uprawnienia, zanim zaimportowany agent będzie mógł zmienić wiadomości, trackery, lorebooki, tła, sprite'y, multimedia, urządzenia haptyczne, dane About me, prompty lub obrazy. Zaufane funkcje importuj osobno, przejrzyj je i samodzielnie podłącz do agenta. Wyłączenie przełącznika w **Danger zone** powstrzymuje zaimportowanych agentów przed uruchamianiem.

<a id="activation-questions"></a>

## Pytania aktywacyjne

Pytanie aktywacyjne sprawdza, czy ostatnia scena potrzebuje twojego agenta. Wychwytuje parafrazy, które umykają słowom kluczowym. Wymaga ustawienia **Decision model** (model decyzyjny), czyli małego modelu, który odpowiada na pytania typu tak lub nie. Wybierz go w panelu Connections. Zobacz [Modele decyzyjne](../connections/decision-models.md). Gdy **Decision model** ma domyślną wartość **None** (brak), pola pytania pozostają wyłączone, a agent z pytaniem działa tak, jakby go nie miał.

1. Otwórz własnego agenta.
2. Wpisz **Question** (pytanie) o długości do 500 znaków. Działają w nim makra `{{user}}` i `{{char}}`.
3. Ustaw **Run when probability is at least** (uruchom przy prawdopodobieństwie co najmniej) na próg dla tego agenta. Agent uruchamia się, gdy prawdopodobieństwo odpowiedzi "tak" osiąga ten próg, więc wyższe wartości pomijają więcej uruchomień. Edytor pokazuje wartość zalecaną dla twojego modelu: 0,5 dla lokalnych modeli czatu i kont Decision, 0,3 lub 0,5 dla większości wbudowanych modeli decyzyjnych albo 0,1 dla wbudowanych modeli Open-Jev. Sprawdź ją na własnych czatach po zmianie modelu. Zobacz [Progi](../connections/decision-models.md#thresholds).
4. Opcjonalnie: w sekcji **Pokaż modelowi decyzyjnemu** wybierz **Obrazy** (od 1 do 3 najnowszych) lub **Klipy**, które model ma obejrzeć przy ocenie pytania, oraz **Pytaj tylko wtedy, gdy obraz lub klip jest w** kilku najnowszych wiadomościach. Wymaga to wbudowanego modelu decyzyjnego, który je odczytuje (Liquid d1, Valen lub Winnow, a dla klipów pełnej wersji Valen); w przeciwnym razie opcja jest wyszarzona. Po ustawieniu zakresu agent jest pomijany w turach bez obrazu lub klipu w tym zakresie. Każdy obraz lub klip spowalnia odpowiedź na pytanie. Zobacz [Obrazy i klipy](../connections/decision-models.md#pictures-and-clips).
5. Opcjonalnie: ustaw **Bypass the question after this many messages without a successful run** (pomiń pytanie po tylu wiadomościach bez udanego uruchomienia). Po tylu wiadomościach pytanie jest pomijane, więc model, który ciągle odpowiada "nie", nie zablokuje na dobre uruchamiania agenta. Słowa kluczowe i częstotliwość nadal obowiązują.

Napisz pytanie jako stwierdzenie o ostatniej wiadomości, na przykład `The latest message moves the scene to a new place.` Mały model oceniał je trafniej niż `Did the scene change?` Zobacz [Pisanie stwierdzeń](../prompts/conditional-prompts.md#writing-statements).

Jak to działa:

- Słowa kluczowe i częstotliwość są sprawdzane najpierw, więc pominięty agent nie kosztuje żadnego żądania decyzyjnego. Pytania o tej samej głębokości skanowania są grupowane w każdej fazie.
- **Scan depth** ustala wiadomości używane zarówno przez słowa kluczowe, jak i przez pytanie.
- Agenci w fazie Pre-generation i Parallel korzystają z czatu sprzed odpowiedzi. Agenci w fazie Post-processing widzą też gotową odpowiedź.
- Przekroczenie czasu, niedostępny model lub nieprawidłowa odpowiedź pozwalają agentowi działać normalnie. Limit czasu zależy od rodzaju modelu i od tego, czy model musi najpierw rozumować. Zobacz [Limity czasu](../connections/decision-models.md#time-limits).
- Zaimportowani agenci z pytaniem aktywacyjnym lub stwierdzeniami decyzyjnymi pokazują informację z linkiem do przewodnika o modelach decyzyjnych. Bez modelu decyzyjnego agent uruchamia się zawsze, gdy pozwalają na to słowa kluczowe i **Trigger cadence** (częstotliwość uruchamiania), a stwierdzenia decyzyjne w promptach są traktowane jako "nie".

Pytania aktywacyjne działają tak samo u agentów do pobrania, z wyjątkiem tych wymienionych w sekcji [Słowa kluczowe i pytania aktywacyjne](built-in-agents.md#activation-keywords-and-questions).

<a id="decision-statements-in-the-agents-prompt"></a>

## Stwierdzenia decyzyjne w prompcie agenta

Pytanie aktywacyjne decyduje, czy agent się uruchomi. Stwierdzenie decyzyjne w **Prompt template** steruje tym, jakie instrukcje dostaje uruchomiony agent. Składnię opisuje przewodnik [Prompty warunkowe](../prompts/conditional-prompts.md#asking-the-decision-model):

```text
{{#if decision:"In the latest message, the characters move to a different location"}}
Update the location field.
{{else}}
Leave the location as it is.
{{/if}}
```

Dzięki nim w spokojnych turach wysyłasz mniejszy prompt. Tracker może aktualizować miejsce tylko wtedy, gdy się zmieniło. Agent obrazowy może opisać nowy obraz tylko wtedy, gdy zmieniła się scena. Agent muzyczny może zmienić utwór tylko wtedy, gdy zmienił się nastrój. Żeby wybrać jeden z kilku zestawów instrukcji, użyj `{{#if decision_choice:"The kind of scene in the latest message" == "combat"}}`, potem `{{else if decision_choice:"The kind of scene in the latest message" == "dialogue"}}` i tak dalej. Zobacz [Prompty warunkowe](../prompts/conditional-prompts.md#asking-the-decision-model).

- Agenci w fazie Pre-generation i Parallel czytają czat sprzed odpowiedzi i współdzielą odpowiedzi z głównym promptem. Agenci w fazie Post-processing czytają gotową odpowiedź, a ich stwierdzenia są zadawane ponownie z jej udziałem.
- Ponowne uruchomienie agenta wykorzystuje udane odpowiedzi, które nadal są w pamięci podręcznej dla tej samej tury, modelu i stwierdzeń. Zobacz [Ponowne używanie odpowiedzi](../prompts/conditional-prompts.md#answer-reuse).
- W prompcie agenta `{{char}}` jest zastępowane imionami wszystkich postaci w czacie, więc w grupie `{{char}} is angry` staje się "Kaelen, Alyssa is angry". Podaj imię postaci albo napisz "a character".
- Bez odpowiedzi stwierdzenie jest traktowane jako "nie". Zadbaj, żeby gałąź `{{else}}` miała sens, bo wielu użytkowników nie ma modelu decyzyjnego.

Agenci zainstalowani z repozytorium Marinara-Agents renderują prompty tak samo.

## Powiązane przewodniki

- [Agenci: pomocnicy AI w czatach](agents-overview.md)
- [Repozytoria agentów i rozszerzenia zewnętrzne](agent-repositories.md)
- [Modele decyzyjne](../connections/decision-models.md)
- [Agenci do pobrania: przegląd pakietów](built-in-agents.md)
- [Własne narzędzia](../extending/custom-tools.md)
- [Makra](../prompts/macros.md)
