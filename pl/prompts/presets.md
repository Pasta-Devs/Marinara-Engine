# Edytor presetów i menedżer promptów

Preset to zapisany schemat promptu, czyli tekstu, który Marinara wysyła do modelu przy każdej odpowiedzi. Decyduje o tym, co trafia do promptu i w jakiej kolejności: twoje instrukcje, karta postaci, twoja persona, historia czatu, wpisy z lorebooków i inne elementy. Zbuduj go w **Preset Editor** (edytor presetów), a potem przypisz do czatu.

Presety budują prompt w czatach **Roleplay**. Czaty **Conversation** i **Game** korzystają zamiast tego z jednego pola promptu (zobacz [Czaty Conversation i Game](#conversation-and-game-chats)). Presety nie wymagają klucza API, ale do wysłania promptu nadal potrzebne jest działające konto. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

## Przypisywanie presetu do czatu

Preset nic nie robi, dopóki nie korzysta z niego czat. W czacie **Roleplay** możesz przypisać preset w jednym z dwóch miejsc. Żeby zrobić własny, zobacz [Tworzenie presetu](#create-a-preset).

Z panelu **Presets** (presety):

1. Otwórz czat.
2. W panelu **Presets** znajdź wiersz presetu. Na komputerze najedź kursorem na wiersz, żeby pokazać jego przyciski.
3. Kliknij przycisk czatu ze znakiem plus (**Add … to the active chat**, dodanie do aktywnego czatu). Ptaszek pokazuje, że preset jest w użyciu. Kliknij ptaszek, żeby cofnąć przypisanie.

Z **Chat Settings** (ustawienia czatu):

1. Otwórz czat, a potem **Chat Settings**.
2. Znajdź **Prompt Preset** (preset promptu) i wybierz preset z listy rozwijanej.

Jeśli preset ma zmienne, otwiera się okno **Configure Preset Variables** (konfiguracja zmiennych presetu). Zobacz [Zmienne presetu](preset-variables.md). Przełączenie na inny preset kasuje wcześniejsze wybory zmiennych.

<a id="create-a-preset"></a>
## Tworzenie presetu

1. Otwórz panel **Presets** z górnego paska.
2. Kliknij **Add** (Dodaj, ikona plusa). Otworzy się okno **Create preset** (Utwórz preset).
3. Wpisz nazwę w polu **Name** (nazwa). To pole jest wymagane. Jeśli chcesz, dodaj opis w polu **Description** (opis).
4. Kliknij **Create** (utwórz). Preset otwiera się w **Preset Editor**.
5. Zbuduj prompt w zakładce **Sections** (sekcje).
6. Jeśli zmieniasz coś w innych zakładkach, kliknij **Save** (zapisanie) w prawym górnym rogu.

Zakładka **Sections** (Sekcje) zapisuje się sama: sekcje, grupy i zmienne są zapisywane w trakcie edycji. W pozostałych zakładkach kliknij **Save** po każdej zmianie. **Revert** (Przywróć) wraca do ostatniego zapisu. Jeśli wychodzisz z edytora z niezapisanymi zmianami, Marinara je zapisuje.

Aby wyeksportować preset, kliknij **More** (Więcej, trzy kropki) na górnym pasku, a potem **Export preset** (Eksportuj preset). Jeśli masz niezapisane zmiany, Marinara najpierw prosi o zapisanie. Aby usunąć preset, kliknij **More**, a potem **Delete preset** (Usuń preset).

## Panel Presets

Panel ma cztery zakładki: **Prompts** (prompty), **Regexes** (skrypty regex), **Tools** (narzędzia) i **Profiles** (profile). Każda ma u góry ten sam rząd przycisków i pole wyszukiwania. W zakładce **Prompts** kliknij **Add**, żeby utworzyć preset, albo **Import / Export** (importuj / eksportuj), żeby wczytać plik `.json` lub `.zip` albo zapisać presety jako pliki. Żeby przenieść, wyeksportować lub usunąć kilka naraz, kliknij **More actions** (Więcej działań, trzy kropki obok pola wyszukiwania), a potem **Select presets** (Zaznacz presety). **Select all** (Zaznacz wszystko) zaznacza wszystkie presety widoczne w wynikach wyszukiwania. Zakładka **Regexes** zawiera skrypty regex. Zobacz [Skrypty regex](../extending/regex-scripts.md#manage-your-scripts). Zakładka **Tools** zawiera własne narzędzia. Zobacz [Własne narzędzia](../extending/custom-tools.md). Zakładka **Profiles** zawiera profile ustawień czatu. Zobacz [Profile ustawień](../chats/settings-profiles.md#the-profiles-tab).

- Pole **Search presets** (wyszukiwanie presetów) filtruje listę.
- Menu sortowania oferuje opcje **Manual order** (kolejność ręczna), **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** (najwięcej tokenów) i **Fewest tokens** (najmniej tokenów). Rozmiar obejmuje tylko tekst włączonych sekcji, czyli instrukcje, które preset wysyła zawsze. Sekcje znaczników, takie jak postać, lorebook i historia czatu, są wypełniane osobno dla każdego czatu i nie wliczają się do rozmiaru. Szacunek widać w każdym wierszu. Przy **Manual order** przeciągnij wiersz albo naciśnij <kbd>Alt</kbd>+<kbd>Up</kbd> lub <kbd>Alt</kbd>+<kbd>Down</kbd> na zaznaczonym wierszu. Na ekranie dotykowym naciśnij i przytrzymaj wiersz, żeby go podnieść.
- **New Folder** (nowy folder) grupuje presety. Przeciągnij preset na folder, a nazwę folderu zmień podwójnym kliknięciem lub podwójnym stuknięciem. Foldery mogą zawierać inne foldery: zobacz [Foldery w folderach](../characters/library-organization.md#folders-inside-folders).

Każdy wiersz pokazuje nazwę, format opakowania, liczbę sekcji i autora. Plakietka **DEFAULT** oznacza preset domyślny wyróżniony gwiazdką. Kliknij wiersz, żeby go otworzyć.

### Pływające okno panelu Presets (komputer)

Kliknij **Float Presets** (pływające okno Presets) w nagłówku panelu (przycisk obrazu w obrazie) albo pociągnij mocno za nagłówek, żeby otworzyć panel we własnym oknie obok swojej pracy. W szerokim oknie lista w każdej zakładce pokazuje wiersze w dwóch kolumnach, a w bardzo szerokim w trzech. Okno przesuwasz, dokujesz i zamykasz tak samo jak okno Settings: zobacz [Pływające okno panelu obok twojej pracy](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Zakładki panelu Preset Editor

| Zakładka | Co zawiera |
| --- | --- |
| **Overview** | Nazwa, autor, opis, obrazek i format opakowania. |
| **Parameters** | Początkowe ustawienia generowania. Zobacz [Parametry generowania](generation-parameters.md). |
| **Sections** | Struktura promptu, zbudowana z bloków i znaczników. |
| **Prompts** | Prompty trybów dla czatów Conversation i Game. |
| **Regex** | Skrypty regex powiązane z tym presetem oraz **Scoped regex default** (domyślny tryb skryptów regex przypisanych do postaci). Zobacz [Skrypty regex](../extending/regex-scripts.md). |

### Zakładka Overview

- **Name** to tytuł widoczny w panelu **Presets**.
- **Description** to krótkie podsumowanie.
- **Wrap Format** (format opakowania) decyduje o tym, jak sekcje są formatowane (zobacz [Formaty opakowania](#wrap-formats)).
- **Author** (autor) to opcjonalna nazwa twórcy, przydatna przy udostępnianiu presetu.

Dwa kafelki tylko do odczytu pokazują liczniki **Sections** i **Groups**.

### Zakładka Prompts

- **Conversation Mode** to pole tekstowe na prompt trybu Conversation w tym presecie. Zostaw je puste, żeby używać wbudowanego promptu.
- **Roleplay Mode** nie da się tu edytować. Tryb Roleplay korzysta z promptu złożonego z twoich sekcji w **Sections**.
- **Game Mode** to pole tekstowe na prompt trybu Game w tym presecie. Zostaw je puste, żeby używać wbudowanego promptu.

<a id="game-story-settings"></a>
#### Ustawienia historii gry

Preset może zawierać styl historii, poziom przemocy i granice treści dla trybu Game Mode, aby nie trzeba było ustawiać ich dla każdej gry. Zobacz [Styl historii, przemoc i granice treści](../game/story-settings.md#story-style-violence-and-content-boundaries).

1. W zakładce **Prompts**, w sekcji **Game story settings** (Ustawienia historii gry), włącz **Bring story settings to games that use this preset** (Przenoś ustawienia historii do gier korzystających z tego presetu).
2. Wybierz **Story style** (Styl historii) i poziom **Violence** (Przemoc). **Follow rating** (Zgodnie z kategorią treści) zachowuje w każdej grze domyślny poziom przemocy dla jej kategorii treści.
3. Opcjonalnie: wpisz **Content boundaries** (Granice treści), po jednej w wierszu.
4. Kliknij **Save**.

Gdy wybierzesz preset dla gry, w kreatorze konfiguracji albo w **Chat Settings → Prompt Preset** (ustawienia czatu, preset promptu), gra przejmuje z presetu styl historii i przemoc. Granice z presetu są dodawane do granic już ustalonych w grze, więc żadne z własnych granic gry nie są usuwane. Późniejsze zmiany presetu nie zmieniają gier, w których już go wybrano. Ustawienie jest zachowywane przy powielaniu, eksporcie i imporcie presetu.

## Edycja presetu Marinara's Universal Preset

**Marinara's Universal Preset** to wbudowany preset, który w panelu **Presets** ma oznaczenie **Built-in** (wbudowany). Otwórz go i edytuj jak każdy inny preset. Twoje zmiany zostają po aktualizacji aplikacji Marinara Engine.

Żeby cofnąć swoje zmiany, przywróć wersję wbudowaną:

1. Otwórz preset i kliknij **More** (trzy kropki) na górnym pasku. Gdy preset różni się od wersji wbudowanej, w menu jest **Restore defaults** (Przywróć domyślne).
2. Kliknij **Restore defaults**, a potem jeszcze raz **Restore defaults**, żeby potwierdzić. Twoje zapisane i niezapisane zmiany presetu zostają zastąpione.

Usunięcie presetu w panelu **Presets** również przywraca jego wartości domyślne, a sam preset nie znika, więc czaty, które z niego korzystają, go zachowują.

Gdy aktualizacja przynosi nową wersję presetu, Marinara wprowadza ją tylko wtedy, gdy preset nie ma twoich zmian. Jeśli je ma, twoje zmiany zostają, a **Przywróć domyślne** zastępuje twój preset nową wersją.

Ten preset dostarcza tekst promptu, ale żadnych parametrów generowania, więc jego zakładka **Parameters** nie ma żadnych ustawień. Jego starsze zapisane ustawienia próbkowania, rozumowania, formatowania i tokenów są ignorowane, a zamiast nich obowiązują ustawienia twojego modelu, nadpisania czatu i wartości domyślne aplikacji.

<a id="sections-and-markers"></a>
## Sekcje i znaczniki

W zakładce **Sections** budujesz prompt. Sekcje składają się w całość od góry do dołu.

1. Kliknij **Add Section** (dodanie sekcji).
2. Wybierz **Prompt Block** (blok promptu), znacznik albo sekcję agenta. Lista jest pogrupowana według tego, co sekcja wstawia, a pole wyszukiwania znajduje sekcję po nazwie lub opisie. **In preset** (w presecie) pokazuje, co preset już zawiera.

**Prompt Block** to tekst, który piszesz samodzielnie: instrukcje systemowe, zasady tonu, wszystko, co ma być w każdym prompcie. Znacznik nie ma własnego tekstu. Marinara wypełnia go bieżącą zawartością czatu w chwili wysyłania promptu.

| Znacznik | Co wstawia |
| --- | --- |
| **Character Info** | Szczegóły karty aktywnej postaci. |
| **Persona** | Szczegóły twojej aktywnej persony. |
| **Chat History** | Wiadomości czatu. |
| **Recent History** (najnowsza historia) | Najnowsze wiadomości czatu, wydzielone z **Chat History**. Zobacz [Podział historii za pomocą Recent History](#split-the-history-with-recent-history). |
| **Chat Summary** | Zebrane podsumowanie czatu. |
| **Older Summaries** (starsze podsumowania) | Starsze podsumowania, które **Semantic retrieval** przywołuje dla odpowiedzi, wzięte z **Chat Summary**. Zobacz [Przenoszenie przywołanych podsumowań za pomocą Older Summaries](#move-recalled-summaries-with-older-summaries). |
| **Dialogue Examples** | Przykładowe dialogi postaci. |
| **Lorebook Marker (All)** | Wszystkie aktywne wpisy z lorebooków. |
| **Lorebook Marker (Before)** | Wpisy z lorebooków ustawione na wstawianie przed. |
| **Lorebook Marker (After)** | Wpisy z lorebooków ustawione na wstawianie po. |
| **Przywoływanie pamięci** | Wspomnienia, które [Memory Recall](../agents/memory.md) znajduje dla każdej odpowiedzi. Bez tego znacznika trafiają tuż przed historię czatu. |

Wiersz znacznika ma plakietkę **MARKER**. W większości znaczników nie da się nic wpisać. Używaj **Lorebook Marker (All)**, chyba że chcesz rozdzielić wpisy z lorebooków na te przed i te po.

Pięć rzadziej używanych znaczników:

- **Current Scene Summary** (podsumowanie bieżącej sceny) i **Recalled Scenes** (przywołane sceny) umieszczają podsumowania tworzone przez Advanced Memory Recall. Bez znacznika **Recalled Scenes** pojawiają się one przed historią czatu. Zobacz [Advanced Memory Recall](../agents/advanced-memory.md#preset-placement).
- **Others' Public Faces** (publiczny wizerunek innych postaci) umieszcza publiczne wizerunki pozostałych postaci w grupowym czacie Roleplay w trybie Individual z włączoną opcją **Others' Public Faces**. Umieść go obok **Character Info** lub **Persona**, żeby opisy całej obsady były razem. Bez tego znacznika albo gdy jest ukryty trafiają one tuż po pierwszej wiadomości systemowej. Zobacz [Czaty grupowe](../chats/group-chats.md).
- **Current Wardrobe** (bieżąca garderoba) umieszcza notatkę o tym, co każda postać ma na sobie w tym czacie. Bez tego znacznika trafia ona tuż po historii czatu. Ukryj znacznik, żeby pominąć notatkę. Zobacz [Tworzenie i edycja postaci](../characters/creating-and-editing-characters.md).
- **ID Macro Cards** (karty wstawiane makrem identyfikatora) umieszcza karty postaci, które wciągasz do promptu, wpisując identyfikator karty postaci w podwójnych nawiasach klamrowych. Bez tego znacznika trafiają w domyślne miejsce. Zobacz [Makra promptów](macros.md).

Bez włączonego znacznika **Dialogue Examples** niepuste przykładowe dialogi trafiają do **Character Info** za scenariuszem, w formacie opakowania presetu. Dodaj ten znacznik, żeby wybrać ich miejsce. Marinara nigdy nie wstawia ich dwa razy.

Jeśli czat ma aktywne lorebooki, a preset nie ma żadnego znacznika lorebooka, pojawia się ostrzeżenie: "Add a lorebook marker when this preset should receive active lorebook entries." Dodaj taki znacznik, żeby wpisy dotarły do modelu. Zobacz [Lorebooki – przegląd](../lorebooks/overview.md).

Jeśli masz własnych agentów z włączoną opcją "inject as section", menu dodawania pokazuje **Agent Sections** (sekcje agentów). Każda z nich wstawia najnowszy wynik danego agenta, a dookoła można dopisać własne instrukcje.

### Edycja sekcji

1. Kliknij nazwę sekcji albo jej strzałkę, żeby ją rozwinąć.
2. Zmień jej **Name** albo rolę (**System**, **User** lub **Assistant**).
3. W sekcji **Prompt Block** edytuj tekst. To pole obsługuje [makra](macros.md).

Każda zmiana zapisuje się sama.

Kontrolki wiersza:

- **Duplicate** (powielenie) kopiuje sekcję.
- Ikona oka włącza ją lub wyłącza.
- **Delete** (usunięcie) ją usuwa.
- Aby zmienić kolejność, przeciągnij uchwyt, użyj strzałek w górę i w dół albo przytrzymaj palec na sekcji na ekranie dotykowym.

### Grupy

Grupa zamyka kilka sekcji w jednym pojemniku.

1. W zakładce **Sections** kliknij **Groups** (grupy), a potem **New Group** (nowa grupa).
2. Kliknij nazwę grupy, żeby ją zmienić.
3. Rozwiń sekcję i wybierz grupę z jej listy rozwijanej **Group**.

Przy formacie **XML** grupa staje się jednym tagiem nadrzędnym. Przy **MARKDOWN** staje się jednym nagłówkiem. Sekcje tej samej grupy, które nie sąsiadują ze sobą, dostają osobne tagi lub nagłówki. Usunięcie grupy nie usuwa jej sekcji. Przestają one tylko należeć do grupy.

### Pozycja i głębokość

Każda sekcja ma w swoim edytorze ustawienie **Position** (pozycja).

- **Ordered (in sequence)** (po kolei) umieszcza sekcję tam, gdzie stoi na liście. To zwykły wybór.
- **Depth (from end of chat)** (głębokość od końca czatu) umieszcza ją określoną liczbę wiadomości przed końcem czatu, według liczby **Depth**. Głębokość 0 oznacza miejsce za ostatnią wiadomością. Używaj tego do przypomnień, które model ma widzieć blisko najnowszych wiadomości.

<a id="wrap-formats"></a>
## Formaty opakowania

Pole **Wrap Format** w zakładce **Overview** ustala, jak opakowana jest każda sekcja.

| Format | Wynik |
| --- | --- |
| **XML** | Każda sekcja jest umieszczona w tagach. Grupy stają się tagami nadrzędnymi. To ustawienie domyślne. |
| **MARKDOWN** | Każda sekcja dostaje nagłówek. Grupy stają się nagłówkami wyższego poziomu. |
| **NONE** | Bez opakowania. Treść jest wysyłana w takiej formie, w jakiej ją zapisano. |

XML pasuje do większości modeli. Pozostałe formaty wypróbuj tylko wtedy, gdy model lepiej odpowiada bez tagów.

Aby wysłać jeden **Prompt Block** bez jego tagu lub nagłówka, rozwiń go i włącz przełącznik **Send without wrapper** (wysyłanie bez opakowania). Tag grupy nadal może go otaczać, więc jeśli blok ma być zupełnie bez opakowania, usuń go z grupy. Znaczniki zawsze zachowują swoje opakowanie, a przełącznik jest ukryty, gdy format to **NONE**.

<a id="conversation-and-game-chats"></a>
## Czaty Conversation i Game

Te czaty nie budują promptu z sekcji. Korzystają z jednego promptu trybu. W **Chat Settings** sekcja **Prompt Preset** ma listę rozwijaną **Prompt source** (źródło promptu) z twoimi presetami. Na początku stoi na **Default conversation prompt** albo **Default game prompt**, a gdy nie masz żadnych presetów, pokazuje **No presets available**. Gdy otwarty jest czat w trybie Conversation, panel **Presets** nie ma przycisku dodawania presetu do czatu.

Pod listą rozwijaną plakietka pokazuje, skąd pochodzi prompt.

| Plakietka | Znaczenie |
| --- | --- |
| **Default** | Wbudowany prompt. |
| **Preset** | Prompt wybranego presetu. |
| **Style** | Prompt wybranego stylu promptu mistrza gry. Tylko czaty Game. |
| **Custom** | Zmiana lokalna, obowiązująca tylko w tym czacie. Ma pierwszeństwo przed wszystkimi pozostałymi. |

Pole tekstowe pokazuje prompt, który jest w użyciu. Edytuj je, żeby utworzyć lokalną kopię dla tego czatu. Jeśli twój tekst dokładnie odpowiada presetowi lub wartości domyślnej, Marinara traktuje go jako niezmieniony. Dopóki istnieje własna zmiana, widać ikonę resetowania (podpowiedź **Reset to default prompt**).

Czaty Game mają więcej kontrolek. **Story style**, **Violence**, **Content boundaries** i **Rating guidelines** (Wytyczne kategorii treści) określają, co może zawierać historia gry. Zobacz [Zmiana ustawień podczas gry](../game/story-settings.md#change-them-during-a-game). Dwie kolejne kształtują prompt. **GM prompt style** (styl promptu mistrza gry) zastępuje tylko prompt trybu Game, a lokalna zmiana w czacie nadal ma pierwszeństwo. **Extra instructions** (dodatkowe instrukcje) dodaje tekst do promptu trybu Game, do 2000 znaków, na przykład "Write in the style of Terry Pratchett."

<a id="order-sections-for-prompt-caching"></a>
## Kolejność sekcji a pamięć podręczna promptów

Pamięć podręczna promptów pozwala usłudze ponownie wykorzystać już odczytany początek promptu, dzięki czemu długie czaty kosztują mniej i odpowiadają szybciej. Usługa ponownie wykorzystuje prompt tylko do pierwszego tekstu, który zmienił się od poprzedniej wiadomości. Dlatego tekst, który się nie zmienia, trzymaj blisko początku, a ten, który zmienia się często, umieszczaj pod koniec promptu. Rozliczanie i minimalna długość tekstu zapisywanego w pamięci podręcznej zależą od dostawcy i modelu.

Tekst, który często zmienia się między wiadomościami:

- **Przywołane wspomnienia.** Domyślnie znajdują się przed historią czatu, więc gdy się zmieniają, usługa nie może ponownie wykorzystać historii z pamięci podręcznej. Aby samodzielnie wybrać ich miejsce, dodaj do presetu znacznik **Przywoływanie pamięci**. Przeciągnij go pod sekcję **Historia czatu** albo ustaw jego pole **Pozycja** na **Głębokość (od końca czatu)**, aby umieścić go wewnątrz historii. Wspomnienia odczytane przed historią pomagają zachować większą zgodność odpowiedzi z nimi, więc domyślnie pozostają przed historią.
- **Przywołane podsumowania.** Podsumowania, które przywołuje **Semantic retrieval**, zmieniają się w ten sam sposób. Znacznik **Older Summaries** przenosi je pod historię. Zobacz [Przenoszenie przywołanych podsumowań za pomocą Older Summaries](#move-recalled-summaries-with-older-summaries).
- **Szczegóły zmieniające się w trakcie historii**, takie jak wpisy lorebooków lub sekcje agentów. Umieść je między **Chat History** a **Recent History**. Zobacz [Podział historii za pomocą Recent History](#split-the-history-with-recent-history).
- **Bloki decyzyjne i zmienne presetu.** Zmieniona gałąź decyzji lub wartość zmiennej zmieniona przez decyzję zatrzymuje ponowne wykorzystanie promptu od tego miejsca. Niezmieniony wcześniejszy fragment nadal można wykorzystać. Zobacz [Bloki decyzyjne i pamięć podręczna promptu](#decision-blocks-and-prompt-caching).
- **Przycięta historia czatu.** Gdy **Limit Context Messages** usuwa najstarszą wiadomość co turę, początek historii zmienia się co turę. Zobacz [Usuwanie starych wiadomości partiami](generation-parameters.md#drop-old-messages-in-steps).

Na bezpośrednim koncie Anthropic z włączonym **Enable prompt caching** (Włącz zapis promptu w pamięci podręcznej) Marinara oznacza koniec promptu systemowego i wiadomość czatu oddaloną od najnowszej o liczbę wiadomości z **Cache depth** (Głębokość pamięci podręcznej; domyślnie 5). Zmiana przed historią może unieważnić zapis do granicy promptu systemowego i późniejszą historię. Zmiana za oznaczoną granicą historii może zachować część w pamięci podręcznej. Zobacz aktualny [przewodnik Anthropic po pamięci podręcznej promptów](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) lub [przewodnik OpenAI po pamięci podręcznej promptów](https://developers.openai.com/api/docs/guides/prompt-caching) danego dostawcy.

<a id="decision-blocks-and-prompt-caching"></a>
### Bloki decyzyjne i pamięć podręczna promptu

Sekcja może zawierać blok decyzyjny `{{#if decision:"..."}}`, dzięki czemu ta część jest wysyłana tylko wtedy, gdy stwierdzenie o czacie jest prawdziwe. Zobacz [Pytanie modelu decyzyjnego](conditional-prompts.md#asking-the-decision-model).

Bloki decyzyjne, które często się zmieniają, umieszczaj pod koniec promptu, na przykład w instrukcjach po historii lub notatce autora o małej głębokości. Trzymaj decyzję blisko początku tylko wtedy, gdy jej odpowiedź rzadko się zmienia. Opcje zmiennych presetu działają tak samo, ponieważ ich tekst trafia tam, gdzie pojawia się `{{name}}`. Własna pamięć podręczna odpowiedzi aplikacji Marinara, która ponownie wykorzystuje odpowiedzi na decyzje przy ponownym generowaniu, jest oddzielna od pamięci podręcznej promptów dostawcy. Zobacz [Ponowne wykorzystanie odpowiedzi](conditional-prompts.md#answer-reuse).

Stwierdzenia w wyłączonych sekcjach i grupach nigdy nie są zadawane i nie liczą się do **Decision statements per turn** (stwierdzenia decyzyjne na turę).

## Sprawdzanie, co dostało AI

**Peek Prompt** pokazuje kompletnie złożony prompt dla danej wiadomości. To najszybszy sposób na zdiagnozowanie dziwnej odpowiedzi. Zobacz [Peek Prompt: zobacz, co dostał model AI](../chats/peek-prompt.md).

<a id="split-the-history-with-recent-history"></a>
## Podział historii za pomocą Recent History

**Recent History** wstawia najnowsze wiadomości czatu w swoim miejscu na liście, a **Chat History** wstawia starsze. Sekcje umieszczone między tymi dwoma znacznikami trafiają między starsze i nowsze wiadomości. Wykorzystaj to do szczegółów, które zmieniają się w trakcie historii, takich jak miejsce sceny lub obecne osoby. Szczegóły, które nigdy się nie zmieniają, pozostają nad **Chat History**.

1. W zakładce **Sections** kliknij **Add Section**, a potem **Recent History**. Znacznik trafia tuż za **Chat History**.
2. Rozwiń go i ustaw **Recent messages** (ostatnie wiadomości). Domyślna wartość to 4.
3. Przeciągnij sekcje, które się zmieniają, takie jak **Lorebook Marker** (znacznik lorebooka) lub sekcja agenta, między **Chat History** a **Recent History**.

Pomaga to na dwa sposoby. Model czyta zmieniające się szczegóły blisko najnowszych wiadomości, więc o nich pamięta. Starsze wiadomości pozostają takie same przy każdej kolejnej wiadomości, więc usługa z pamięcią podręczną promptów może je ponownie wykorzystać. W przypadku modelu Claude z włączoną pamięcią podręczną punkt zapisu historii w pamięci podręcznej trafia na koniec starszych wiadomości.

- **Max messages** (maksymalna liczba wiadomości) w **Chat History** liczy obie części razem. Zostaw to pole puste, żeby wysłać wszystkie wiadomości.
- Jeśli wiadomości jest mniej niż wartość **Recent messages**, wszystkie trafiają do **Recent History**.
- Sekcja z ustawieniem **Depth (from end of chat)** liczy tylko wiadomości czatu. Głębokość większa niż **Recent messages** umieszcza ją wśród starszych wiadomości i uniemożliwia ponowne wykorzystanie ich z pamięci podręcznej.
- Bez **Chat History** znacznik **Recent History** wysyła całą historię. Znacznik **Recent History** nad **Chat History** lub drugi taki znacznik niczego nie wysyła. W każdym z tych przypadków wiersz pokazuje ostrzeżenie.
- Przy formacie **XML** starsze wiadomości są opakowane w `<chat_history>`, nowsze w `<recent_history>`, a najnowsza wiadomość w `<last_message>`.
- Starsze wersje aplikacji Marinara Engine nie rozpoznają **Recent History** i mogą odrzucić preset z tym znacznikiem podczas importu.

<a id="move-recalled-summaries-with-older-summaries"></a>
## Przenoszenie przywołanych podsumowań za pomocą Older Summaries

W długim czacie Roleplay z włączonym **Semantic retrieval** odpowiedź dostaje najnowsze podsumowania oraz starsze, które pasują do tego, co dzieje się teraz. Bez tego znacznika **Chat Summary** zawiera jedne i drugie. Z nim **Chat Summary** zachowuje najnowsze podsumowania, a **Older Summaries** wstawia przywołane podsumowania w swoim miejscu. Zobacz [Semantic retrieval](../agents/memory.md#semantic-retrieval).

Ta kolejność dobrze się sprawdza:

1. **Chat Summary**: najnowsze podsumowania, tuż przed wiadomościami, które po nich następują.
2. **Chat History**: starsze wiadomości.
3. **Older Summaries**: starsze podsumowania pasujące do tego, co dzieje się teraz.
4. Znaczniki lorebooka i inne sekcje, które się zmieniają.
5. **Recent History**: najnowsze wiadomości.

Przywołane podsumowania mogą zmieniać się z każdą wiadomością. Pod **Chat History** nie powodują już, że historia pozostaje poza pamięcią podręczną promptu.

Aby go dodać, kliknij **Add Section**, a potem **Older Summaries**. Znacznik trafia tuż przed **Recent History**. Bez **Recent History** trafia tuż za **Chat Summary** i możesz przeciągnąć go niżej.

- Liczba najnowszych i przywołanych podsumowań wynika z suwaków w sekcji **Semantic retrieval** w panelu **Chat Summary** danego czatu.
- Gdy **Semantic retrieval** jest wyłączone albo brakuje źródła embeddingów, wszystkie podsumowania zostają w **Chat Summary**, a znacznik niczego nie wysyła.
- Gdy znacznik jest ukryty, przywołane podsumowania wracają do **Chat Summary**.
- Przy włączonym Advanced Memory znacznik niczego nie wysyła, bo podsumowania umieszcza samo Advanced Memory.
- Używany jest tylko pierwszy znacznik **Older Summaries** w presecie.
- **Peek Prompt** pokazuje pod plakietką **Exact Text Model Request**, gdzie trafiło każde podsumowanie. Jego **Live Preview** niczego nie przywołuje, więc wszystkie podsumowania są tam w **Chat Summary**.
- Starsze wersje aplikacji Marinara Engine nie rozpoznają **Older Summaries** i mogą odrzucić preset z tym znacznikiem podczas importu.

## Powiązane przewodniki

- [Zmienne presetu](preset-variables.md)
- [Makra promptów](macros.md)
- [Parametry generowania](generation-parameters.md)
- [Profile ustawień](../chats/settings-profiles.md)
- [Panel **Chat Settings** – przegląd](../chats/chat-settings.md)
- [Peek Prompt: zobacz, co dostał model AI](../chats/peek-prompt.md)
