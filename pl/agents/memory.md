# Memory recall i podsumowania czatu

Każdy model AI czyta naraz tylko ograniczoną ilość tekstu. Ten limit nazywa się oknem kontekstu. W długim czacie najstarsze wiadomości wypadają poza to okno i AI o nich zapomina. Marinara Engine (dalej: Marinara) ma kilka sposobów, żeby przywrócić tę historię. Ten przewodnik pokazuje, jak włączyć każdy z nich i co zrobić, gdy nie działa.

## Którą funkcję pamięci wybrać?

Zacznij od **Memory recall** (wyszukiwanie w dawnych wiadomościach). Działa bez dodatkowej konfiguracji, bo Marinara może korzystać z wbudowanego modelu embeddingów na twoim komputerze. Podsumowania dodaj, gdy czaty zrobią się bardzo długie.

| Funkcja | Co robi | Gdzie działa |
| --- | --- | --- |
| **Przywoływanie pamięci** | Przeszukuje starsze wiadomości, które nie mieszczą się już w prompcie, pod kątem fragmentów związanych z twoją ostatnią wiadomością i dodaje te fragmenty. | We wszystkich trybach |
| **Chat summary** (podsumowanie czatu) | Zastępuje stare wiadomości krótkimi streszczeniami. | Roleplay |
| **Automatic summarization** (automatyczne podsumowywanie) | Podsumowuje każdy dzień, a potem każdy tydzień. Zawsze włączone. | Conversation |
| [**Advanced memory recall**](advanced-memory.md) (zaawansowane przywoływanie pamięci) | Wspólnie zarządza bieżącą historią, podsumowaniami scen i przywołanymi fragmentami. Opcjonalne. | Roleplay i Game mode |

Memory recall i podsumowania robią co innego i mogą działać jednocześnie. Tryb Game mode ma Memory recall oraz opcjonalnie Advanced memory recall (zobacz [W trybie Game mode](advanced-memory.md#in-game-mode)). Nie ma własnej funkcji podsumowań.

Agenci do pobrania [Long-Term Memory](built-in-agents.md#long-term-memory) i [Memory Nag](built-in-agents.md#memory-nag) to osobne pakiety z własnymi magazynami wspomnień.

## Memory recall

Memory recall korzysta z embeddingów. Embedding to liczbowy odcisk palca znaczenia wiadomości. Marinara zapisuje wcześniejsze wiadomości w małych grupach, nazywanych fragmentami. Porównuje odcisk palca nowej wiadomości z zapisanymi odciskami i dodaje do promptu najbliższe fragmenty.

### Włączanie Memory recall

1. Otwórz czat i kliknij **Chat settings** (ustawienia czatu).
2. Znajdź sekcję **Memory recall**.
3. Włącz **Enable memory recall** (włączenie Memory recall).

Ustawienie działa osobno dla każdego czatu. Jest domyślnie włączone w czatach Conversation oraz w czatach Roleplay i Game, które mają aktywną scenę. W pozostałych czatach jest domyślnie wyłączone.

Gdy funkcja Memory recall jest wyłączona, Marinara nie tworzy dla czatu nowych fragmentów, chyba że czyta je jeden z jego własnych agentów. Te, które już istnieją, pozostają. Po włączeniu Marinara nadrabia zaległości w tle i tworzy fragmenty z wiadomości napisanych w czasie, gdy funkcja była wyłączona. Możesz dalej czatować. W długim czacie trwa to chwilę. Jeśli do embeddingów służy konto, te starsze wiadomości trafiają do jego usługi.

Jeśli to nie zadziałało: Memory recall potrzebuje źródła embeddingów (następna sekcja). Jeśli żadnego nie ustawisz, Marinara używa swojego wbudowanego modelu, więc większość osób może pominąć tę sekcję. Sprawdź, czy sekcja **Memory recall** w ogóle się pojawia. Niektóre kontenerowe wersje aplikacji Marinara Engine, znane jako Marinara Lite, całkowicie ją wyłączają.

<a id="set-the-embedding-source-optional"></a>

### Ustawianie źródła embeddingów (opcjonalnie)

Memory recall potrzebuje modelu, który tworzy odciski palca. Jeśli nic nie ustawisz, Marinara używa wbudowanego modelu embeddingów (zobacz niżej), co dla większości osób jest najprostszym rozwiązaniem. Żeby zamiast tego korzystać z usługi, ustaw ją w koncie, a nie w ustawieniach czatu.

Zanim zaczniesz: potrzebujesz konta, które oferuje embeddingi. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

1. Otwórz **Connections** (Połączenia) i kliknij model, aby otworzyć **Edit model** (edycja modelu).
2. Kliknij **More** (więcej) i znajdź **Semantic search (embeddings)** (wyszukiwanie semantyczne).
3. Wpisz nazwę modelu embeddingów, na przykład `text-embedding-3-small`.
4. Opcjonalnie: ustaw **Embedding endpoint URL** (adres URL endpointu embeddingów), żeby zmienić adres.
5. Opcjonalnie: użyj **Embedding provider** (dostawca embeddingów), żeby pożyczyć klucz i adres z innego konta. **Same as this provider** (ten sam dostawca) zachowuje własny klucz i adres tego konta.

Część usług nie oferuje embeddingów. Marinara prosi wtedy o wybranie osobnego konta do embeddingów, na przykład konta zgodnego z OpenAI, konta Google albo wbudowanego modelu.

Żeby używać jednego źródła wszędzie, wybierz je dla zadania **Embeddings** (embeddingi) na karcie **Jobs** (zadania) panelu **Connections**. Korzystają z niego konta, które nie mają własnego modelu embeddingów. Własne ustawienie konta nadal ma pierwszeństwo.

Gdy nie ma konta do embeddingów ani domyślnego ustawienia **Embeddings**, Marinara przechodzi na wbudowany model embeddingów. Pobiera go jeden raz i uruchamia na twoim komputerze, bez klucza API. Zobacz [Konfiguracja modelu wbudowanego](../connections/local-model.md).

To samo ustawienie napędza wyszukiwanie semantyczne w lorebookach, więc konfigurujesz je raz dla obu funkcji.

### Przeglądanie zapisanych wspomnień i zarządzanie nimi

1. Otwórz **Chat settings → Memory recall**.
2. Kliknij **Access memories for this chat** (dostęp do wspomnień tego czatu). Otworzy się okno **Memories for this chat** (wspomnienia tego czatu). Przy włączonym Advanced memory przeglądarka pozostaje w panelu bocznym **Chat settings**.

Okno pokazuje liczbę zapisanych fragmentów i przybliżoną liczbę tokenów. Każda karta fragmentu pokazuje zakres dat, liczbę wiadomości, czas utworzenia i status.

| Status | Znaczenie |
| --- | --- |
| **Vectorized** | Odcisk palca jest gotowy i można go przeszukiwać. |
| **Waiting for vector** | Odcisk palca dopiero powstaje. |
| **Embedding unavailable** | Żadne źródło embeddingów nie mogło go zbudować. |

Na pasku narzędzi są przyciski eksportu, importu, ponownej wektoryzacji i wyczyszczenia wspomnień.

- Ikona kosza przy fragmencie otwiera okno **Forget memory**. Potwierdź przyciskiem **Forget**.
- Ikona wyczyszczenia wszystkiego otwiera okno **Clear memories**. Potwierdź przyciskiem **Clear**. Usuwa to wspomnienia do przywoływania, a nie wiadomości czatu.
- **Re-vectorize all** (zwektoryzuj wszystko ponownie) przebudowuje każdy fragment z bieżących wiadomości. Użyj tego przycisku po zmianie modelu embeddingów.
- Eksport zapisuje plik `.marinara.json`. Import przyjmuje pliki `.json` lub `.marinara` i dołącza ich zawartość.

<a id="what-memory-recall-adds"></a>

### Co dodaje Memory recall

Memory recall przywołuje tylko wiadomości, których prompt już nie zawiera. Dopóki cały czat mieści się w oknie kontekstu, nic nie dodaje, bo AI już czyta każdą wiadomość. Gdy starsze wiadomości zostają pominięte, żeby prompt się zmieścił, przywoływanie przeszukuje właśnie je.

- Fragment jest przywoływany tylko wtedy, gdy żadnej z jego wiadomości nie ma w prompcie.
- Przywołane wspomnienia też zajmują miejsce. Po ich dodaniu najstarsze wiadomości, które jeszcze by się zmieściły, mogą zostać pominięte, żeby zwolnić to miejsce. Przywoływanie może odzyskać także je.
- Wiadomości pominięte przez **Limit wiadomości w kontekście** są traktowane jako znajdujące się poza promptem.
- Wspomnienia zaimportowane z innego czatu mogą być przywoływane w dowolnym momencie.

Żeby przywoływanie mogło wybierać dowolne wcześniejsze wiadomości, włącz **Przywołuj z całego czatu** pod **Włącz przywoływanie pamięci**. Wspomnienia często powtarzają wtedy wiadomości, które prompt już zawiera. Powtórzenia kosztują tokeny, a ponieważ wspomnienia znajdują się przed historią czatu i zmieniają się co turę, pamięć podręczna promptów usługi nie może ponownie wykorzystać historii.

Przywołane wspomnienia trafiają tuż przed historię czatu. Żeby samodzielnie ustalić ich miejsce, dodaj znacznik **Przywoływanie pamięci** do presetu czatu. Zobacz [Kolejność sekcji dla pamięci podręcznej promptów](../prompts/presets.md#order-sections-for-prompt-caching). W prompcie trybu Conversation ich położenie wyznacza makro `{{memories}}`.

Podgląd na żywo w [Podglądzie promptu](../chats/peek-prompt.md) nie uruchamia Memory recall. Przy włączonym przywoływaniu może pokazywać więcej historii, niż trafia do generowania odpowiedzi.

### Jak zachowuje się Memory recall

- Marinara tworzy fragmenty w tle po każdej odpowiedzi, gdy **Enable memory recall** jest włączone. Gdy jest wyłączone, robi to tylko wtedy, gdy czat używa [własnego agenta](custom-agents.md), który ma **Access vectors and embeddings** (Dostęp do wektorów i embeddingów) oraz źródło **Recalled memories** (przywołane wspomnienia).
- Fragment powstaje dopiero z co najmniej 5 nowych wiadomości.
- Słabe dopasowania są pomijane, więc przywoływanie może nic nie zwrócić, nawet gdy wspomnienia istnieją. Na przywołane wspomnienia przypada tylko niewielka część promptu.
- Po zmianie modelu embeddingów stare fragmenty przestają pasować. Przebuduj je.
- Usunięcie wiadomości czatu usuwa też jego fragmenty.

<a id="chat-summary-roleplay"></a>

## Chat summary (Roleplay)

Chat summary ściska starsze wiadomości w krótkie streszczenia, nazywane wpisami podsumowania. Każdy wpis może napisać AI albo ty, a każdy da się włączyć i wyłączyć. Funkcja jest przeznaczona wyłącznie dla czatów Roleplay.

Otwórz **Chat settings** i rozwiń sekcję **Chat summary** pod **Lorebooks**. Na komputerze możesz wydzielić ją do osobnego okna. Zobacz [Otwieranie sekcji w osobnym oknie](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

### Tworzenie wpisu podsumowania

1. W sekcji **Summary scope** (zakres podsumowania) wybierz **Last** (ostatnie), żeby objąć najnowsze wiadomości, albo **Range** (zakres), żeby wskazać zakres wiadomości.
2. Kliknij **Generate** (generuj), żeby AI napisało wpis, albo **Write** (napisz), żeby wpisać go samodzielnie.

Każdy wpis pokazuje tytuł, zakres źródłowy lub liczbę wiadomości, ramy czasowe, jeśli je ma, oraz szacowaną liczbę tokenów. Ramy czasowe określają, kiedy w fabule rozgrywają się wydarzenia z wpisu, na przykład "Dzień 3, wieczór". AI uzupełnia je, gdy prompt podsumowania o to prosi, a wbudowany prompt zawiera taką prośbę. Możesz je też ustawić przyciskiem **Edit** (edytuj). Możesz go włączyć lub wyłączyć, rozwinąć, zmienić przyciskiem **Edit** albo usunąć przyciskiem **Delete** (usuń). **Show inactive** (pokaż nieaktywne) i **Hide inactive** (ukryj nieaktywne) zmieniają to, co pokazuje lista. **Activate all** (aktywuj wszystkie) i **Deactivate all** (dezaktywuj wszystkie) przełączają naraz wszystkie wpisy.

Żeby zmienić kilka wpisów, zaznacz je (na komputerze kliknij z wciśniętym klawiszem Shift, żeby zaznaczyć zakres), a potem użyj **Enable selected** (włącz zaznaczone) lub **Disable selected** (wyłącz zaznaczone).

Jeśli włączone jest **Review agent outputs** (przeglądanie wyników agentów), podsumowania AI czekają na twoje zatwierdzenie. Zobacz [Zatwierdzanie zapisów agentów i Agent suite](approvals-and-agent-suite.md).

### Automatic summaries

Panel **Automatic summaries** (automatyczne podsumowania) dba o aktualność podsumowań w trakcie rozmowy.

1. Włącz **Enabled** (włączone).
2. W polu **Every** ustaw, ile wiadomości, twoich i AI, mija między podsumowaniami. Domyślnie jest to 5, a zakres wynosi od 1 do 200.
3. Ustaw **Read behind**, aby określić, na ile najnowszych odpowiedzi AI czeka podsumowanie. Domyślna wartość to 1: najnowsza odpowiedź jest podsumowywana dopiero po nadejściu kolejnej, więc zmiana jej wariantu nigdy nie zmienia odpowiedzi już objętej podsumowaniem. Wartość 0 obejmuje najnowszą odpowiedź. Zakres wynosi od 0 do 20.
4. Opcjonalnie: kliknij **Backfill summary** (uzupełnienie podsumowania), żeby podsumować starszy czat, który nigdy nie miał podsumowań. Pojawi się pasek postępu. Kliknij **Stop** (zatrzymaj), żeby przerwać wcześniej.

Każde automatyczne podsumowanie obejmuje tylko wiadomości, których nie obejmuje jeszcze żadne podsumowanie. Liczenie zaczyna się po najnowszej wiadomości objętej dowolnym podsumowaniem, więc po użyciu **Backfill** lub samodzielnym utworzeniu podsumowania następne automatyczne podsumowanie czeka na liczbę nowych wiadomości ustawioną w **Every**. W czacie bez podsumowań pierwsze automatyczne podsumowanie obejmuje tylko najnowsze wiadomości. Użyj **Backfill summary**, aby podsumować pozostałe.

### Prompt podsumowania, dostawca i rozmiar wyniku

- **Summary prompt** (prompt podsumowania): wybierz zapisany prompt z listy. **Edit** otwiera prompty: możesz tam zmienić instrukcje, których używa AI, dodać nowy przyciskiem **New template** (nowy szablon) albo duplikować, edytować i usuwać zapisane. Szablony są globalne: wybranie jednego w czacie Roleplay zmienia prompt we wszystkich czatach Roleplay.
- **Summary provider** (dostawca podsumowań): konto, które pisze podsumowania. W pierwszej kolejności używa domyślnego konta agentów, a w drugiej własnego konta czatu.
- **Maximum output size** (maksymalny rozmiar wyniku): jak długie może być podsumowanie. Domyślnie jest to 4096 tokenów, a zakres wynosi od 1 do 32768.

### Źródła kontekstu

To, co model podsumowań dostaje poza promptem i wiadomościami, które podsumowuje; wybierasz to tak jak źródła kontekstu agenta. Każde żądanie podsumowania wymienia też z imienia wszystkie postacie czatu, także te, których nie ma w bieżącej scenie, żeby podsumowanie używało właściwych imion. Dotyczy to **Generate**, **Range**, **Backfill** i Automatic summaries; **Combine** nic z tego nie dostaje.

- **Characters** (postacie): karty wszystkich postaci czatu. **Public face** (publiczny wizerunek) wysyła tylko imię i Public face każdej z nich. Domyślnie włączone, ustawione na **Wizerunek publiczny**.
- **Persona**: karta twojej persony, w opcji **Public face** albo **Full card** (pełna karta). Domyślnie włączone, ustawione na **Wizerunek publiczny**.
- **Tracker data**: tracker w stanie z ostatniej podsumowywanej wiadomości albo tylko wybrane przez ciebie sekcje, plus data, godzina i miejsce wszędzie tam, gdzie zmieniły się w tych wiadomościach. Domyślnie wyłączone.
- **Lorebook entries**: wpisy zawsze aktywne oraz wpisy, których słowa kluczowe pojawiają się gdziekolwiek w podsumowywanych wiadomościach, niezależnie od głębokości skanowania lorebooka. Domyślnie wyłączone.
- **Author notes** (notatki autora): bieżące notatki autora czatu. Domyślnie wyłączone.

Tak jak opcje wyświetlania poniżej, te ustawienia dotyczą każdego czatu Roleplay, dopóki nie zmienisz ich w jednym czacie. Wtedy **Save as default** (zapisanie jako domyślne) ustawia wybór z tego czatu jako domyślny, a **Reset** go przywraca.

### Opcje wyświetlania

- **Summary headers & present range**: oznacza każdy wpis w prompcie odpowiedzi zakresem wiadomości, ramami czasowymi i tytułem, na przykład `Messages #40–#55 · Day 3 — The harbor`, oraz wskazuje, które wiadomości prompt wysyła w całości. Ta linia trafia do bloku `<context>` tuż przed najnowszą wiadomością, razem z danymi trackerów, bo zmienia się z każdą wiadomością. Domyślnie wyłączone. Dotyczy każdego czatu w trybie Roleplay, chyba że zmienisz tę opcję w jednym czacie. Wtedy **Save as default** ustawia wybór z tego czatu jako domyślny, a **Reset** go przywraca.
- **Private notes**: pozwala podsumowaniom zachować fakty, które znają tylko niektóre postacie. Domyślnie wyłączone, z **Save as default** i **Reset** jak wyżej. Zobacz [Prywatne notatki](#private-notes).
- **Hide summarised messages** (ukrywanie podsumowanych wiadomości): ukrywa surowe wiadomości, gdy obejmie je podsumowanie. Domyślnie wyłączone.
- **Recent message tail** (końcówka najnowszych wiadomości): określa, ile najnowszych wiadomości pozostaje widocznych nawet przy włączonym ukrywaniu. Domyślnie jest to 10. Działa każda liczba całkowita od 0 w górę. Wartość 0 ukrywa całą podsumowaną porcję. Wyższe wartości zwiększają rozmiar i koszt promptów.
- **Collapse hidden messages** (zwijanie ukrytych wiadomości): zmienia wygląd ukrytych wiadomości w zapisie czatu.

Końcówka ogranicza podsumowane wiadomości. Podsumowana wiadomość starsza niż końcówka od razu przestaje trafiać do promptu, jeszcze zanim ukryje ją następne podsumowanie. Starsza wiadomość, której nie obejmuje jeszcze żadne podsumowanie, nadal jest wysyłana, bo jej pominięcie oznaczałoby jej utratę. Gdy są takie wiadomości, Chat summary pokazuje ich liczbę pod **Recent message tail**. Kliknij **Backfill summary**, żeby je podsumować.

Przy włączonej opcji **Usuwaj stare wiadomości partiami** (Ustawienia czatu → Parametry zaawansowane) końcówka jest liczona wstecz od najnowszej wiadomości objętej podsumowaniem, a nie od najnowszej wiadomości. Podsumowane wiadomości opuszczają wtedy prompt tylko w turze, w której zapisuje się nowe podsumowanie, więc początek historii czatu pozostaje taki sam między podsumowaniami, a pamięć podręczna promptów nadal go wykorzystuje. Zobacz [Usuwanie starych wiadomości partiami](../prompts/generation-parameters.md#drop-old-messages-in-steps).

<a id="private-notes"></a>

### Prywatne notatki

Niektóre fakty należą tylko do niektórych postaci: sekret, kłamstwo znane tylko kłamcy, scena, której inna postać nie widziała. Gdy **Private notes** jest włączone, model podsumowań może dodać takie fakty do wpisu jako prywatne notatki, każdą z postaciami, które ją znają. Notatka wskazuje postacie z imienia; imię, które nie pasuje do żadnej postaci czatu, jest pomijane, a notatka bez znanego imienia jest pomijana razem z nim.

W prompcie odpowiedzi każda postać widzi tylko notatki, które ją wskazują, po wspólnym tekście podsumowania, jako jeden blok na grupę postaci, na przykład `[Known only to Kaito: Kaito took the key from the desk.]`. W scalonym czacie grupowym postacie odpowiadające razem współdzielą jeden prompt: każdy blok pojawia się raz, z oznaczeniem postaci, które wskazuje, a model dostaje informację, kto go zna, zamiast pokazywania go wyłącznie tym postaciom. Notatki są dopasowywane według imienia postaci, więc dwie postacie o tym samym imieniu dzielą je. Agenci, którym wysyła się podsumowanie czatu, Advanced memory i embeddingi podsumowania nigdy nie widzą prywatnych notatek. Agent, który edytuje prompt odpowiedzi, czyta ten prompt takim, jaki jest, razem z notatkami.

Dopóki **Private notes** jest włączone, karta **Summary prompt** ma zakładkę **Private notes**. Jej prompt mówi modelowi podsumowań, co jest prywatne i jak pisać każdą notatkę. Wbudowany prompt prosi o fakty w trzeciej osobie, z krótką linijką, którą postać naprawdę powiedziała, gdy pokazuje, jak mówi, żeby później można było dopasować jej głos. Wybierz **Edit**, żeby zmienić prompt na miejscu, na przykład żeby każda postać zachowała wspomnienie w pierwszej osobie; działa to też w czacie z jedną postacią. **Reset to default** przywraca wbudowany prompt. Aplikacja dodaje format odpowiedzi po twoim prompcie, więc edycja nie może zepsuć sposobu odczytu notatek. Prompt obowiązuje we wszystkich czatach, a prompt importu Long-Term Memory nigdy go nie dostaje.

Rozwiń wpis, żeby przeczytać jego notatki. W **Edit** zmień tekst notatki, wybierz, kto ją zna, dodaj notatkę przyciskiem **Add private note** albo usuń którąś. Wpis może zawierać notatki i nie mieć tekstu podsumowania.

Gdy wpisy są łączone, skracany jest tylko tekst podsumowania. Ich notatki przechodzą bez zmian, każda z etykietą wpisu, z którego pochodzi, na przykład `Messages #12–#20 — The harbor`. Wpisów, które razem mają ponad 50 notatek, nie da się połączyć. Najpierw usuń część notatek.

Wyłączenie **Private notes** zatrzymuje nowe notatki. Zapisane już notatki zostają w swoich wpisach i nadal trafiają do swoich postaci; usuń je w **Edit**, żeby się ich pozbyć. Przy włączonym Advanced memory odpowiedzi dostają podsumowania przez Advanced memory, które używa tylko ich wspólnego tekstu, więc żadna postać nie otrzymuje prywatnych notatek.

### Semantic retrieval

Długie czaty zbierają wiele podsumowań. Gdy **Semantic retrieval** jest włączone, odpowiedź zachowuje najnowsze podsumowania i przywołuje spośród starszych tylko te, które pasują do tego, co dzieje się teraz, zamiast wysyłać wszystkie. Wymaga źródła embeddingów, tego samego, którego używa Memory recall (zobacz [Ustawianie źródła embeddingów](#set-the-embedding-source-optional)). Przy włączonym Advanced memory podsumowania przywołuje Advanced memory i to ustawienie nie jest używane.

- **Recent summaries** są zawsze zachowywane.
- **Older summaries** określa, ile starszych podsumowań odpowiedź może przywołać.
- **Relevance threshold** odrzuca przywołane podsumowania, które pasują zbyt słabo.

Odpowiedź dostaje oba rodzaje w sekcji **Chat summary** presetu, przywołane na początku. Aby wysłać przywołane gdzie indziej, na przykład po historii czatu, dodaj do presetu znacznik **Older summaries**. Zobacz [Przenoszenie przywołanych podsumowań za pomocą Older summaries](../prompts/presets.md#move-recalled-summaries-with-older-summaries).

Żeby porównywać podsumowania z rozmową, Marinara zamienia każde w wektor (embedding) i zapisuje go razem z czatem. Dopóki Semantic retrieval jest włączone, każde podsumowanie dostaje swój wektor wkrótce po zapisaniu lub edycji, niezależnie od tego, czy napisano je ręcznie, utworzyło je Automatic summaries, czy backfill albo combine. Pod suwakami Chat summary pokazuje, ile podsumowań ma wektor, na przykład `12/15 summaries vectorized`, i który model embeddingów je tworzy:

- **Vectorize N missing** tworzy teraz brakujące wektory. Użyj tego po włączeniu Semantic retrieval w czacie, który ma już podsumowania.
- **Re-vectorize all** tworzy wszystkie wektory od nowa. Użyj tego po zmianie modelu embeddingów.

<a id="see-which-summaries-a-reply-used"></a>

### Sprawdzanie, których podsumowań użyła odpowiedź

**Active context** (aktywny kontekst) w **Chat settings** wylicza pod **Chat summary** podsumowania, które dostała ostatnia odpowiedź, tak jak wylicza wpisy lorebooka. Wiersz z liczbą mówi, ile ich jest i ile mniej więcej tokenów zajmują. **Chat summary** na liście u góry otwiera panel Chat summary.

- **RECALLED** (przywołane): starsze podsumowanie, które przywołało Semantic retrieval, razem z wynikiem dopasowania, na przykład `Vector 0.312`.
- **RECENT** (najnowsze): jedno z najnowszych podsumowań, które Semantic retrieval zawsze zachowuje.
- **ALWAYS** (zawsze): wysłane, bo Semantic retrieval jest wyłączone albo jest włączone, ale nie mogło wybrać (na przykład bez źródła embeddingów).

Przywołane podsumowania są na początku, potem najnowsze. Każdy wiersz pokazuje wiadomości, które obejmuje, na przykład `#12–#40`, oraz wiersz `Known only to …` dla każdej grupy postaci wymienionej w jego prywatnych notatkach. Wybierz wiersz, żeby przeczytać jego tekst i notatki. **Open** (otwarcie) przechodzi do tego wpisu w panelu Chat summary.

Odpowiedź napisana przez starszą wersję aplikacji Marinara nie ma takiego zapisu. Do następnej odpowiedzi Active context pokazuje podsumowania, które dostaje każda odpowiedź, i oznacza listę jako oszacowanie; przywołane podsumowania pojawią się po tej odpowiedzi. Przy włączonym Advanced memory Active context pokazuje jeden wiersz zamiast wielu wierszy, bo o tym, co dostaje każda odpowiedź, decyduje Advanced memory.

<a id="when-messages-change"></a>

### Gdy wiadomości się zmieniają

Każdy wpis zapamiętuje tekst wiadomości, które obejmuje. Gdy edytujesz jedną z tych wiadomości, przełączasz się na inną jej wersję przez swipe lub ją usuwasz, wpis pokazuje **Messages changed** (zmienione wiadomości). Ukrycie lub pokazanie wiadomości się nie liczy. Wpisy napisane przed dodaniem tej funkcji zaczynają być śledzone przy pierwszym sprawdzeniu przez Chat summary, więc wcześniejsze edycje się nie wyświetlają.

Oznaczony wpis ma dwa przyciski i nic się nie zmienia, dopóki jednego nie wybierzesz:

- **Re-summarize** (ponowne podsumowanie) pisze wpis od nowa z jego wiadomości, także tych, które ukrył, z użyciem bieżącego **Summary prompt** i bieżących źródeł kontekstu. Wiadomość ukryta przed AI przez ciebie samodzielnie zostaje pominięta, a wpis przestaje ją obejmować. Wpis zachowuje swoje miejsce na liście, pozostaje włączony lub wyłączony i zachowuje wiadomości, które ukrył. Jeśli wpis był edytowany ręcznie, Chat summary najpierw pyta, ponieważ twoje zmiany zostaną zastąpione. Pyta także w przypadku wpisów napisanych przed rozpoczęciem śledzenia, bo nie potrafi stwierdzić, czy były edytowane. Gdy **Private notes** jest włączone, nowe notatki zastępują stare; gdy jest wyłączone, wpis zachowuje swoje notatki. Wpisu, który obejmuje ponad 500 wiadomości, nie da się podsumować ponownie.
- **Keep as is** (pozostawienie bez zmian) zostawia tekst bez zmian i usuwa oznaczenie do czasu, aż wiadomości znów się zmienią.

Połączenie oznaczonego wpisu daje wpis połączony, który też jest oznaczony. Gdy Advanced memory jest włączone, wpisy nigdy nie są oznaczane: Advanced memory samo utrzymuje swoje podsumowania na bieżąco.

<a id="deleting-messages"></a>

### Usuwanie wiadomości

Usuwanie wiadomości aktualizuje również wpisy podsumowań, niezależnie od tego, czy wiadomości trafiają na zakładkę **Trash** (Kosz), czy nie:

- Wpis, którego wszystkie wiadomości zostały usunięte, znika razem z nimi.
- Usunięcie ostatnich wiadomości czatu usuwa także każdy wpis obejmujący którąkolwiek z nich, tak jak **Branch from here** (utworzenie gałęzi stąd) pomija takie wpisy. Wpis dodany samodzielnie przyciskiem **Write** w opcji **Last** nie obejmuje żadnych wiadomości, więc zostaje na miejscu.
- Wpis, który traci część swoich wiadomości, podczas gdy inne pozostają, nie zmienia się i pokazuje **Messages changed**. Zobacz [Gdy wiadomości się zmieniają](#when-messages-change).

Pozostałe wiadomości ukrywane dotąd przez usunięty wpis znowu stają się widoczne, tak jak przy ręcznym usunięciu wpisu. Przywrócenie wiadomości z zakładki **Trash** nie przywraca ich wpisów.

### Scalone czaty grupowe

W scalonym czacie grupowym jedna odpowiedź przemawia w imieniu wszystkich postaci. Część wpisu napisana dla określonych postaci, na przykład `{{#if char == "Kaito"}}…{{/if}}`, jest zachowywana dla każdej postaci, której dotyczy, i oznaczana informacją, kto ją zna, na przykład "known only to Kaito". Części, które dostaje tylko **Narrator** (narrator) z Advanced memory, pozostają pominięte. W czatach grupowych, w których postacie odpowiadają po kolei, oraz w czatach z jedną postacią każda postać czyta wpisy tak jak dotychczas, a Narrator czyta każdą część.

## Automatic summarization (Conversation)

Czaty Conversation podsumowują każdy dzień kalendarzowy, a zakończone tygodnie łączą w podsumowanie tygodnia. Prompt zawiera potem tylko podsumowania tygodni, podsumowania dni z bieżącego tygodnia i dzisiejsze wiadomości. Działa to samodzielnie i nie da się tego wyłączyć.

### Edycja podsumowań

1. Otwórz czat Conversation i kliknij **Chat settings**.
2. Znajdź sekcję **Automatic summarization**.
3. Kliknij **Edit summaries** (edycja podsumowań).

Okno pokazuje najpierw tygodnie, a potem dni, których jeszcze nie połączono w podsumowanie tygodnia. Rozwiń wpis, żeby edytować jego tekst w polu **Summary** (podsumowanie) i wiersze **Key details** (kluczowe szczegóły).

### Ustawianie, kiedy kończy się dzień

- **Day rollover hour** (godzina zmiany dnia): godzina, o której na potrzeby podsumowań zaczyna się nowy dzień. Domyślnie jest to 4 AM. Możesz wybrać dowolną godzinę od 12 AM do 11 AM. Wiadomości sprzed tej godziny liczą się do dnia poprzedniego. Wybierz porę, o której nie piszesz. Jeśli zmienisz to ustawienie, gdy podsumowania już istnieją, Marinara ostrzega, że starsze podsumowania powstały przy poprzedniej godzinie.
- **Recent message tail** (końcówka najnowszych wiadomości): ile dzisiejszych najnowszych wiadomości zostaje w dosłownym brzmieniu po podsumowaniu. Domyślnie jest to 10. Wyższe wartości zwiększają rozmiar i koszt promptów.

### Uzupełnianie brakujących dni

Dzień może nie mieć podsumowania, na przykład po imporcie starego czatu. W oknie panel **Missing summaries** (brakujące podsumowania) ma przycisk **Backfill** (uzupełnij). Ponawia on próbę dla najwyżej 14 ostatnich dni naraz. Zmiana modelu podsumowań nie przepisuje istniejących wpisów dziennych ani tygodniowych.

<a id="advanced-memory-recall-roleplay-and-game-mode"></a>

## Advanced memory recall (Roleplay i Game mode)

<a id="fixing-memory-problems"></a>
<a id="optional-decision-model"></a>
<a id="deciding-who-sees-new-messages"></a>
<a id="turn-it-on"></a>
<a id="settings"></a>
<a id="prepare-existing-history"></a>
<a id="re-scan-scenes"></a>
<a id="character-recollections"></a>
<a id="in-game-mode"></a>
<a id="advanced-memory-reference"></a>
<a id="how-scenes-are-detected-and-summarized"></a>
<a id="the-live-window-and-the-budget"></a>
<a id="what-recall-returns"></a>
<a id="access-memories-for-this-chat"></a>
<a id="who-can-read-a-scene"></a>
<a id="how-decision-recall-works"></a>
<a id="preset-placement"></a>
<a id="limits"></a>

Advanced memory recall to opcjonalny tryb, który wspólnie zarządza oknem bieżącej historii, podsumowaniami ciągłości i starymi fragmentami. Dzieli czat na sceny, podsumowuje każdą zakończoną scenę i przywołuje sceny oraz dokładne wiadomości, które mają znaczenie dla danej odpowiedzi. Działa bez przełącznika Agents i nie wymaga pobieranego agenta. Konfigurację, ustawienia i szczegóły działania opisuje osobny przewodnik: [Advanced memory recall](advanced-memory.md). Przejdź od razu do sekcji [Naprawianie problemów z pamięcią](advanced-memory.md#fixing-memory-problems), [Opcjonalny model decyzyjny](advanced-memory.md#optional-decision-model) lub [Decydowanie, kto widzi nowe wiadomości](advanced-memory.md#deciding-who-sees-new-messages). Szczegóły działania znajdziesz w sekcji [Szczegółowy opis Advanced memory](advanced-memory.md#advanced-memory-reference).

<a id="troubleshooting"></a>

## Rozwiązywanie problemów

| Problem | Rozwiązanie |
| --- | --- |
| Memory recall nic nie przywołuje | Sprawdź, czy skonfigurowane jest źródło embeddingów. Jeśli fragmenty mają status **Embedding unavailable**, ustaw model w sekcji **Semantic search (embeddings)** albo użyj wbudowanego modelu. Zobacz [Konfiguracja modelu wbudowanego](../connections/local-model.md). |
| Fragmenty mają status **Waiting for vector** | Daj im czas. Odciski palca powstają po odpowiedziach, gdy **Enable memory recall** jest włączone. |
| Nic nie wydaje się powiązane | Przywoływanie dodaje tylko blisko powiązane wspomnienia. To normalne, że nic nie dodaje. |
| Memory recall nic nie dodaje, gdy czat jest krótki | To oczekiwane zachowanie. Przywoływanie dodaje tylko wiadomości, które nie mieszczą się już w oknie kontekstu. Zobacz [Co dodaje Memory recall](#what-memory-recall-adds). |
| Przywoływanie pogorszyło się po zmianie modelu embeddingów | Kliknij **Re-vectorize all** w oknie **Memories for this chat**. |
| Podsumowania nie powstają | Czat potrzebuje działającego konta tekstowego. Chat summary używa **Summary provider**. Jeśli żadne nie działa, generowanie zostaje pominięte. |
| Podsumowania AI nigdy się nie pojawiają | **Review agent outputs** może czekać na twoje zatwierdzenie. |
| Podsumowanie utknęło | Nieudane podsumowania są ponawiane po chwili. Uruchom **Backfill summary** (Roleplay) albo **Backfill** (Conversation). |

W przypadku innych problemów zobacz [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md).

## Powiązane przewodniki

- [Advanced memory recall](advanced-memory.md)
- [Konfiguracja modelu wbudowanego](../connections/local-model.md)
- [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md)
- [Tryb Conversation: pierwsze kroki](../conversation/getting-started.md)
- [Tryb Roleplay: pierwsze kroki](../roleplay/getting-started.md)
- [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md)
