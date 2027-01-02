# Advanced memory recall

Advanced memory recall to opcjonalny tryb, który wspólnie zarządza oknem bieżącej historii, podsumowaniami ciągłości i starymi fragmentami. Dzieli czat na sceny, podsumowuje każdą zakończoną scenę i przywołuje sceny oraz dokładne wiadomości, które mają znaczenie dla danej odpowiedzi. Działa bez przełącznika Agents i nie wymaga pobieranego agenta. Działa w trybach Roleplay i Game mode. Prostsze funkcje pamięci opisuje przewodnik [Memory recall i podsumowania czatu](memory.md).

## Włącz Advanced memory recall

1. Otwórz **Chat settings → Memory recall** (Ustawienia czatu → Przywoływanie pamięci).
2. Włącz **Advanced memory recall** (Zaawansowane przywoływanie pamięci). Możesz też włączyć **Automatic context and memory handling** (Automatyczne zarządzanie kontekstem i pamięcią) pod sekcją Agents w kreatorze konfiguracji Roleplay.
3. Ustaw **Maximum allowed context before compression (tokens)** (Maksymalny kontekst przed kompresją (tokeny)) w granicach okna kontekstu twojego modelu.
4. Ustaw **Summary and recall budget (tokens)** (Budżet podsumowań i przywoływania (tokeny)) w ramach tego limitu.
5. Opcjonalnie: wybierz **Helper model** (Model pomocniczy).

W czacie, który ma już historię, najpierw kliknij **Prepare existing history** (Przygotuj istniejącą historię), opisane niżej. Ustawienia i postęp są widoczne zarówno w kreatorze, jak i w panelu bocznym **Chat settings** (Ustawienia czatu), na komputerze i telefonie. Przeglądarka archiwum pozostaje w panelu bocznym.

## Ustawienia

| Ustawienie | Domyślnie | Co robi |
| --- | --- | --- |
| **Maximum allowed context before compression (tokens)** | 65 000 | Gdy wysyłany prompt osiągnie ten rozmiar, starszy kontekst zostaje odcięty i podsumowany do przywoływania. |
| **Summary and recall budget (tokens)** | 6 500 | Jaka część kontekstu przypada na wspomnienia. Zalecane jest co najmniej 10% maksimum. |
| **Helper model** | Konto agentów, potem konto czatu | Podejmuje decyzje o scenach, pisze podsumowania i dba o ciągłość. |
| **Maximum recalled scenes** (Maksymalna liczba przywołanych scen) | 3 | Górna granica liczby scen przywoływanych przy jednej odpowiedzi. 0 wyłącza opcjonalne przywoływanie scen. |
| **Moving context** (Przesuwanie kontekstu) | Od 3 do 5 wiadomości | Liczba wiadomości w każdym przywołanym fragmencie. 0 dla obu wartości daje podsumowania bez fragmentów. |
| **Standalone scene check interval (messages)** (Interwał samodzielnego sprawdzania scen (wiadomości)) | 5 | Ile nowych wiadomości mija między sprawdzeniami scen. |
| **Use decision model** (Używaj modelu decyzyjnego) | Wyłączone | Pozwala modelowi decyzyjnemu wykrywać końce scen i wybierać wspomnienia. |
| **Decide who sees new messages** (Decyduj, kto widzi nowe wiadomości) | Wyłączone | Tylko czaty grupowe, w których postacie odpowiadają po kolei. |
| **Character recollections** (Wspomnienia postaci) | Wyłączone | Daje każdej postaci jej własne wspomnienie sceny. |

Domyślny budżet to 10% domyślnego maksimum. Późniejsza zmiana maksimum go nie zmienia. Limit obejmuje cały szacowany wysyłany prompt: instrukcje, wiadomości, przywołany kontekst, narzędzia i załączniki. Tokeny odpowiedzi i zapas bezpieczeństwa są liczone osobno. To szacunek, a nie dokładny pomiar tokenizera ani limit rozliczeniowy.

Wszystkie wywołania podsumowań pamięci używają **Chat summary → Maximum output size** (Podsumowanie czatu → Maksymalny rozmiar wyniku), z co najmniej 8 196 tokenami wyjściowymi, żeby zostawić miejsce na rozumowanie.

<a id="prepare-existing-history"></a>

## Przygotowanie dotychczasowej historii

1. Kliknij **Prepare existing history**. Przed rozpoczęciem widać ustalone modele.
2. Poczekaj. Przygotowanie przetwarza starszą historię partiami i pokazuje bieżący etap.
3. Użyj **Pause processing** (Wstrzymaj przetwarzanie), żeby zatrzymać. Ukończona praca zostaje zachowana. Użyj **Resume processing** (Wznów przetwarzanie), żeby kontynuować, nawet po zamknięciu panelu, restarcie serwera lub aktualizacji aplikacji.

Nieudane wywołanie modelu zachowuje wcześniejszą poprawną pamięć i pokazuje błąd do ponowienia. Nie resetuj pamięci po błędzie: **Resume processing** wykorzystuje ukończone podsumowania. Ostatnia trwająca scena pozostaje otwarta i dostaje podsumowanie, gdy się zamknie.

Jeśli odzyskana historia zmieni scenę objętą ręczną poprawką, wyłącz tę pamięć, żeby zachować jej tekst do wglądu, albo ją usuń, a potem ponownie przygotuj historię. **Fix** (Napraw) pomija taką scenę i pokazuje ją na liście, zamiast się zatrzymać.

Gałąź utworzona z przygotowanego czatu, na przykład przyciskiem **Branch from here** (Utwórz gałąź od tego miejsca), zachowuje jego Advanced memory. Jeśli utworzysz gałąź w środku sceny, scena w tej gałęzi zostaje ponownie otwarta. Stare podsumowanie zostaje usunięte, a nowe powstaje, gdy scena się zamknie. Czat Roleplay zaimportowany z pliku **JSONL** z całym czatem, wyeksportowanego z aplikacji Marinara Engine, również zachowuje swoje Advanced memory. Pozostałe zaimportowane czaty są przygotowywane jak zwykle. Zobacz [Eksport i import czatów](../chats/export-import.md).

Usuwanie wiadomości na czacie Roleplay aktualizuje jego Advanced memory w ten sam sposób, bez wywołania modelu, niezależnie od tego, czy wiadomości trafiają na zakładkę **Trash** (Kosz), czy nie:

- Scena, której wszystkie wiadomości zostały usunięte, traci swoje podsumowanie i wszystkie pozostałe wspomnienia z niej.
- Usunięcie ostatnich wiadomości czatu w obrębie zakończonej sceny ponownie otwiera tę scenę, nawet jeśli straciła już wcześniej wiadomości przy wcześniejszym usunięciu. Jej stare podsumowanie zostaje odrzucone, a nowe powstaje, gdy scena się zamknie. Wcześniejsze sceny zachowują swoje podsumowania.
- Scena, która traci część swoich wiadomości, podczas gdy późniejsze wiadomości pozostają, zachowuje swoje podsumowanie i pojawia się jako problem z pamięcią. Zobacz [Naprawianie problemów z pamięcią](#fixing-memory-problems).

Przywrócenie wiadomości z zakładki **Trash** nie przywraca wspomnień usuniętych przez skasowanie. Wiadomości przywrócone na końcu czatu dołączają do bieżącej sceny i są przetwarzane jak nowe wiadomości. Wiadomość przywrócona wcześniej na czacie nie jest ponownie sprawdzana pod kątem zmiany sceny. Jeśli scena zachowała wspomnienia po usunięciu części jej wiadomości, można z nich ponownie korzystać po przywróceniu wszystkich tych wiadomości.

<a id="fixing-memory-problems"></a>

## Naprawianie problemów z pamięcią

Gdy coś w pamięci czatu jest zepsute, na przycisku **Chat settings** pojawia się stale świecąca kropka w twoim kolorze akcentu, a powiadomienie podaje, ile scen ma problemy. Każdy zestaw problemów jest zgłaszany raz, a kropka pozostaje, dopóki nie zostaną rozwiązane. W **Chat settings → Memory recall** problemy są wymienione nad ustawieniami. **Access memories for this chat** (Dostęp do wspomnień tego czatu) pokazuje tę samą kropkę.

Naciśnij **Fix** w powiadomieniu albo na liście, żeby naprawić wszystkie oznaczone sceny za jednym razem. Naprawa używa **Helper model**. **Pause processing** (Wstrzymaj przetwarzanie) ją zatrzymuje, a **Resume processing** (Wznów przetwarzanie) kontynuuje. Fix:

- ponownie pyta model pomocniczy, kto uczestniczył w scenach oznaczonych **Check who was there** (Sprawdź, kto był obecny). Jeśli model nadal nie potrafi tego ustalić, żadna postać nie zyskuje dostępu, a Fix umieszcza scenę na liście do twojego sprawdzenia;
- sprawdza, kto uczestniczył w starszych scenach zapisanych przed wprowadzeniem sprawdzania uczestników;
- pisze nowe podsumowania scen, w których zmieniły się wiadomości, ukryte wiadomości, imiona postaci lub podsumowania, na których się opierają, oraz zakończonych scen bez podsumowania. Podsumowania usunięte przez ciebie pozostają usunięte;
- wznawia pracę nad pamięcią przerwaną przez błąd.

Fix nigdy nie przepisuje podsumowania edytowanego przez ciebie ręcznie. Wymienia takie podsumowania pod **need your review** (do twojego sprawdzenia) i zajmuje się resztą. Nie może zmienić ustawień za ciebie, takich jak zakres wiedzy postaci czy działające połączenie decyzyjne.

Gdy Fix skończy pracę, pokazuje "Advanced memory fixed N scenes" oraz numery scen, które wymagają sprawdzenia. Wybierz numer, żeby otworzyć tę scenę w **Access memories for this chat**. Jeśli panel Chat settings był zamknięty, powiadomienie z przyciskiem **Show** (Pokaż) przeniesie cię tam. Przy kolejnym uruchomieniu Fix nie pyta ponownie o scenę, której nie udało się rozstrzygnąć, więc zapisz jej dostęp postaci samodzielnie.

## Ponowne skanowanie scen

Jeśli zmiany scen zostały przeoczone, na przykład gdy scena nigdy się nie skończyła, użyj **Re-scan scenes** (Skanuj sceny ponownie) w **Chat settings → Memory recall**.

1. Wpisz numer pierwszej i ostatniej wiadomości do sprawdzenia. Pola początkowo zawierają numery wiadomości trwającej sceny.
2. Naciśnij **Re-scan** (Skanuj ponownie).

Advanced memory ponownie wyszukuje zmiany scen w tych wiadomościach i podsumowuje sceny, które się zmieniły. Używa modelu decyzyjnego, gdy włączone jest **Use decision model**, a w przeciwnym razie modelu pomocniczego. Sceny spoza zakresu zachowują swoje granice i podsumowania. Jeśli zmieniłoby się podsumowanie edytowane przez ciebie, ponowne skanowanie zatrzymuje się i wskazuje tę scenę.

<a id="optional-decision-model"></a>

## Opcjonalny model decyzyjny

Model decyzyjny to mały model, który odpowiada na pytania typu tak lub nie. Jest domyślnie wyłączony i zapisywany osobno dla każdego czatu.

1. Włącz **Use decision model** w Advanced memory.
2. Wybierz model w **Memory decision model** (Model decyzyjny dla pamięci). Lista zawiera wbudowane modele decyzyjne, które mogą odpowiadać, i twoje zapisane konta decyzyjne. Zatrzymany wbudowany model uruchamia się, gdy jest potrzebny. Zobacz [Modele decyzyjne](../connections/decision-models.md).

Ten wybór jest niezależny od globalnego domyślnego modelu decyzyjnego.

Model wykrywa granice scen podczas przygotowania historii i sprawdzania trwających scen. Przed nową odpowiedzią wybiera wspomnienia w dwóch przebiegach. Szczegóły opisuje sekcja [Jak działa przywoływanie decyzyjne](#how-decision-recall-works).

Konta u zewnętrznych dostawców otrzymują niedawny tekst rozmowy oraz wstępnie wybrane podsumowania lub wiadomości do oceny i mogą naliczać opłaty za kilka żądań przy jednej odpowiedzi. Przywoływanie filtruje dostęp postaci przed wysłaniem kandydatów.

<a id="deciding-who-sees-new-messages"></a>

## Decydowanie, kto widzi nowe wiadomości

W grupowym czacie Roleplay, w którym postacie odpowiadają po kolei, Advanced memory może decydować, które postacie widzą każdą nową wiadomość. Nie musisz wtedy ukrywać każdej kwestii przed postacią, która opuściła scenę. Scalone czaty grupowe i czaty z jedną postacią tej opcji nie mają.

1. Włącz **Decide who sees new messages** w Advanced memory.

Każda nowa wiadomość, twoja lub postaci, zostaje ukryta przed postaciami, których nie ma w scenie. Działa to tak samo jak ukrycie **Hide from AI** (Ukryj przed AI) dla poszczególnych postaci, które ustawia przycisk na samej wiadomości, więc znacznik z przekreślonym okiem pokazuje, kto jej nie widzi. Twoja wiadomość zostaje rozstrzygnięta zaraz po wysłaniu. Wcześniejsze wiadomości są rozstrzygane, zanim odpowie kolejna postać.

- **Narrator** (Narrator) wybrany tutaj oraz **Narrator character** (Postać narratora) wybrana w ustawieniach komend Roleplay widzą każdą wiadomość. Autor wiadomości zawsze widzi własną. Odbiorca szeptu, którego nie ma w scenie, nadal dostaje szept.
- Przy włączonym **Use decision model** ten model dostaje dla każdej postaci pytanie, czy wyraźnie nie może ona zobaczyć ani usłyszeć wiadomości. Postać, która nie pojawia się w scenie, jest traktowana jako przebywająca gdzie indziej. W przeciwnym razie decyduje **Helper model**. Wiadomość zostaje ukryta tylko wtedy, gdy model ma pewność.
- Model czyta dotychczasowe wiadomości bieżącej sceny i co najmniej kilka ostatnich wiadomości sprzed niej. Dostaje też listę postaci, które zabrały głos od początku sceny. Ta lista to tylko wskazówka: postać, która po cichu się przysłuchuje, nadal liczy się jako obecna.
- Jeśli samodzielnie zmienisz **Hide from AI** wiadomości albo użyjesz `/hide` lub `/unhide`, twój wybór zostaje, a Advanced memory już nigdy nie zmienia tej wiadomości.
- O każdej wiadomości decyzja zapada raz. Jeśli model zawiedzie albo nie odpowie na czas, nic nie zostaje ukryte, a błąd trafia do logu serwera.

W trybie Roleplay przy włączonym Advanced memory nowa odpowiedź postaci może zmienić scenę albo punkt widzenia za pomocą linii podziału, takiej jak `***`, `---` czy `* * *`. Odpowiedź zostaje wtedy zapisana jako osobne wiadomości tej samej postaci, po jednej na każdą część.

- Każda część ma własny krąg odbiorców. **Decide who sees new messages**, **Hide from AI** i szepty działają na każdą część.
- Postać, która napisała odpowiedź, nadal widzi każdą część. Jeśli nie powinna, samodzielnie ukryj przed nią daną część.
- Linia podziału zostaje na początku części, która po niej następuje. Podział wewnątrz bloku kodu albo bloku HTML, takiego jak `<details>`, się nie liczy.
- Myślenie odpowiedzi jest widoczne przy pierwszej części. Nie trafia z powrotem do modelu, nawet przy wyłączonym **Exclude past reasoning** (Pomijaj wcześniejsze rozumowanie).
- Informacje o wiadomości, trackery i wyniki agentów trafiają do ostatniej części.
- Agenci przepisujący, tacy jak Prose Guardian, przepisują każdą część osobno. Przy włączonym **Hold message until rewrite** (Wstrzymaj wiadomość do czasu przepisania) każda część czeka na własne przepisanie. Jeśli jedno przepisanie się nie powiedzie, ta część zostaje w pierwotnym brzmieniu.
- Automatyczne odtwarzanie mowy czyta wszystkie części po kolei.
- Swipe albo ponowne wygenerowanie części tworzy nową wersję tylko tej wiadomości. W przypadku wcześniejszej części nowa wersja zachowuje tekst sprzed pierwszego podziału. Gdy Advanced memory jest już wyłączone albo następna część została usunięta, zachowuje całą odpowiedź.
- Funkcje Continue i Impersonate oraz tury w Game mode nigdy nie dzielą odpowiedzi.

## Osobiste wspomnienia postaci

Włącz **Character recollections**, żeby każda postać miała własne wspomnienie sceny. Opcja jest domyślnie wyłączona.

- Każda postać, która była w zakończonej scenie, dostaje jedno krótkie osobiste wspomnienie, liczące około 50 do 100 słów, napisane w pierwszej osobie i jej własnym głosem. To karta postaci decyduje, na co postać zwraca uwagę. **Narrator**, twoja persona i postacie, które były gdzie indziej, nie dostają żadnego.
- Model może korzystać tylko z tego, co każda postać mogła wiedzieć. Osobiste wspomnienie, które powtarza cztery słowa z rzędu z czegoś, czego jego postać nie mogła wiedzieć, zostaje pominięte. Jeśli model przekaże taki fakt innymi słowami, chronią przed tym tylko instrukcje w prompcie.

Jak pozostają poprawne:

- Osobiste wspomnienie liczy się tylko wtedy, gdy jego postać może przeczytać dokładnie to, co mogła w chwili, gdy je napisano. Jeśli jakaś wiadomość ze sceny zostanie później przed nią ukryta albo jej pokazana, wygenerowane wspomnienie zostaje napisane od nowa. Wspomnienie edytowane przez ciebie nie trafia do promptów, dopóki go nie sprawdzisz i ponownie nie zapiszesz.
- Osobiste wspomnienia nowej sceny powstają w tym samym żądaniu co jej podsumowanie. Jeśli karta postaci jest na to za duża, osobiste wspomnienia powstają później w osobnych żądaniach. Postać, której karta zajmuje ponad połowę miejsca, jakie model pomocniczy ma na scenę, nie dostaje żadnego.
- Włączenie ustawienia w czacie z podsumowanymi scenami dodaje osobiste wspomnienia po jednej scenie naraz; postęp widać jako zadanie **Writing character recollections** (Pisanie wspomnień postaci). Podsumowania scen nigdy się nie zmieniają. **Resume processing** ponawia próbę dla nieudanych scen.
- Jeśli model nie napisze niczego użytecznego, scena zachowuje puste osobiste wspomnienie, dopóki nie zmieni się jej podsumowanie lub tekst, który postać może przeczytać. Możesz napisać je samodzielnie w **Access memories for this chat**.

Gdzie się pojawiają i ile kosztują:

- Osobiste wspomnienia pojawiają się tylko przy przywołanych scenach, pod podsumowaniem sceny i przed jej fragmentem, po jednym wierszu na postać. W czacie grupowym, w którym postacie odpowiadają po kolei, postać widzi tylko własne. W scalonej odpowiedzi pojawia się, podpisane imieniem, wspomnienie każdej obecnej postaci, która pamięta scenę.
- Wliczają się do **Summary and recall budget** (Budżet podsumowań i przywoływania). Najpierw uwzględniane są podsumowania, potem osobiste wspomnienia, a na końcu fragmenty. Gdy zabraknie miejsca, najpierw skracane są fragmenty, a potem pomijane są całe osobiste wspomnienia. Osobiste wspomnienie nigdy nie jest ucinane.
- Osobiste wspomnienia nigdy nie trafiają do **Chat summaries** (Podsumowania czatu) i nigdy nie decydują o tym, które sceny są przywoływane.
- Gdy podsumowanie sceny się zmieni, jej wygenerowane osobiste wspomnienia są pisane od nowa: po każdej odpowiedzi dla najwyżej trzech scen, począwszy od najnowszych. **Prepare existing history**, **Re-scan scenes** i **Resume processing** robią to dla wszystkich.

Edycja i wyłączanie:

- W **Access memories for this chat** otwórz scenę, żeby przeczytać i edytować każde osobiste wspomnienie. Edytowane wspomnienie jest oznaczone etykietą **Manually edited** (Edytowane ręcznie) i nigdy nie zostaje zastąpione. **Delete** (Usuń) na dobre usuwa je z promptów, ale możesz wpisać nowe.
- Wyłączenie ustawienia zachowuje zapisane osobiste wspomnienia, ale nie trafiają one do promptów. Eksport, import i gałęzie je obejmują.

<a id="in-game-mode"></a>

## W trybie Game mode

Czaty w trybie Game mode włączają Advanced memory recall tak samo, w **Chat settings → Memory recall**. Bez tej funkcji sesja Game wysyła w każdej turze całą swoją historię, aż do limitu kontekstu, więc długa sesja kosztuje znacznie więcej tokenów wejściowych na turę. Po włączeniu prompt mieści się w limicie **Maximum allowed context before compression** (Maksymalny kontekst przed kompresją). Bieżąca scena trafia do niego jako bieżące wiadomości, a wcześniejsze sceny jako podsumowania oraz momenty wybrane przez przywoływanie.

- **Game Master czyta wszystkie wspomnienia.** Nie ma wyboru narratora, zakresów wiedzy, automatycznej widoczności wiadomości ani osobistych wspomnień postaci.
- **Rozmieszczenie.** Podsumowania i przywołane sceny trafiają za historię, tuż przed instrukcjami tury dla postaci GM. Instrukcje i historia przed nimi pozostają takie same między turami, więc połączenie z pamięcią podręczną promptów może je wykorzystać ponownie. Gdy scena się kończy, jedno żądanie nie trafia w pamięć podręczną.
- **Źródło.** Podsumowania odpowiadają opowieści w postaci, którą widzisz: uwzględniają twoje zmiany segmentów i pomijają znaczniki komend GM.
- **Sesje.** Nowa sesja zachowuje twoje ustawienia, ale zaczyna własne archiwum. GM nadal dostaje podsumowania wcześniejszych sesji.
- **Model decyzyjny.** Opcjonalny i domyślnie wyłączony. Zobacz [Opcjonalny model decyzyjny](#optional-decision-model). Dodaje niewielkie żądania do każdej tury.
- **Koszt.** Model pomocniczy pisze jedno podsumowanie na scenę i co kilka tur sprawdza, czy scena się zmieniła. Te żądania są niewielkie w porównaniu z ponownym wysyłaniem długiej sesji.
- Podgląd promptu czatu Game nie pokazuje jeszcze Advanced memory. Użyj końcowego inspektora promptu.

## Rozwiązywanie problemów

| Problem | Rozwiązanie |
| --- | --- |
| Scena jest oznaczona **Check who was there** | Naciśnij **Fix** albo otwórz ją w **Access memories for this chat** i użyj **Edit character access** (Edytuj dostęp postaci). |

Problemy z funkcją Memory recall i podsumowaniami opisuje przewodnik [Memory recall i podsumowania czatu](memory.md#troubleshooting).

<a id="advanced-memory-reference"></a>

## Szczegóły Advanced memory

Szczegóły, których większość czytelników nie potrzebuje. Powyższe ustawienia działają bez czytania tej części.

### Jak sceny są wykrywane i podsumowywane

- Wykrywanie scen następuje po zapisaniu głównej odpowiedzi Roleplay. Gdy nadejdzie tyle nowych wiadomości, ile wynosi odstęp, model sprawdzający dostaje wszystkie wiadomości od ostatniego sprawdzenia (najwyżej dwukrotność odstępu), wiadomość, na której zakończyło się ostatnie sprawdzenie, instrukcje dotyczące scen i format wyniku. Wskazuje dokładną wiadomość kończącą każdą scenę albo nie wskazuje żadnej, gdy scena trwa. Liczą się zarówno wiadomości persony, jak i postaci.
- Przy wyłączonym trybie decyzyjnym, gdy nadchodzi czas sprawdzenia sceny, jest ono dołączane do odpowiedniego wywołania trackera po generowaniu, jeśli pozwalają na to widoczność i budżet kontekstu. W przeciwnym razie model pomocniczy wykonuje własne wywołanie. Niepewne przejścia pozostawiają scenę otwartą.
- Tylko wykryte zakończenie uruchamia w tle przygotowanie podsumowania i indeksu wiadomości tej sceny. **Chat settings → Agent activity** (Ustawienia czatu → Aktywność agentów) pokazuje postęp jako **Advanced recall** (Zaawansowane przywoływanie), nawet gdy zwykli agenci są wyłączeni.
- Każde żądanie podsumowania sceny zawiera instrukcje podsumowania, uprawnione wiadomości sceny, pasujące poprawki zakresów i format wyniku JSON. Sceny zbyt duże na jedno żądanie są przetwarzane w zapisywanych partiach, a następnie łączone. Podsumowania używają promptu wybranego w **Summaries** (Podsumowania), także domyślnego. Każde żądanie podsumowania prosi też o historyczne streszczenie bez sekcji bieżącej sytuacji.
- Początkowe wykrywanie w historii może używać modelu głównego lub pomocniczego. Podsumowania zawsze używają pomocniczego.
- Każde podsumowanie zapisuje też, kto uczestniczył w scenie. Imię uczestnika różniące się od karty, na przykład "Kaito" zamiast **Kaito Nakamura**, jest akceptowane, gdy pasuje do dokładnie jednej postaci i nie jest imieniem twojej persony. Imiona wspólne, opisy w rodzaju "Kaito's sister" i imiona z dopiskami w rodzaju "(mentioned)" nie dają dostępu. Gdy model pomocniczy nie poda, kto uczestniczył, scena trafia do wszystkich postaci, a w czacie grupowym zostaje oznaczona **Check who was there**. Scena, w której występujesz tylko ty, pozostaje dostępna tylko narratorowi. Sceny zapisane przed wprowadzeniem sprawdzania uczestników pozostają dostępne tylko narratorowi, dopóki nie sprawdzi ich **Fix** lub **Prepare existing history**. Każda odpowiedź kończąca scenę sprawdza też najwyżej trzy.
- W starszym czacie grupowym, w którym postacie odpowiadają po kolei, potwierdź raz brakujące zakresy wiedzy. Pierwsza wypowiedź postaci nie dowodzi, że znała wszystko, co było wcześniej. Wybierz konkretną postać jako **Narrator** tylko wtedy, gdy powinna omijać ograniczenia uczestnictwa. Globalne **Hide from AI** usuwa turę tylko z bieżącego zapisu. Advanced memory nadal ją skanuje, podsumowuje i indeksuje. Znaczniki początku również skracają bieżący zapis.

### Bieżące okno i budżet

- Pierwszeństwo w prompcie mają stałe podsumowania (zawsze włączone), potem podsumowania wybranych scen, potem osobiste wspomnienia postaci, a na końcu fragmenty wiadomości. Stałe podsumowania mają docelowo zajmować najwyżej 70% budżetu. Łączna pamięć może w razie potrzeby użyć do 2 000 dodatkowych tokenów, w granicach limitu kontekstu. Bieżące wiadomości nie wliczają się do części przeznaczonej na stałe podsumowania.
- Gdy wysyłany prompt osiągnie limit, bieżące okno resetuje się do początku najnowszej sceny dla wszystkich postaci, a potem znów rośnie. Dalsze żądania po wywołaniu funkcji i rzucie kością się nie liczą. Odcięcie widać w **Mark as new start** (Oznacz jako nowy początek) z zaznaczonym **All** (Wszystkie). Odznacz All, żeby je cofnąć. Osobiste flagi początku nadal obowiązują. Jeśli niedokończona scena lub zbyt duże stałe podsumowanie się nie mieści, żądanie używa oznaczonych fragmentów źródłowych i zachowuje najnowsze wiadomości. Zapisane podsumowania i wiadomości nigdy nie są nadpisywane.
- Główne generowanie od razu odczytuje zapisaną pamięć. Nigdy nie czeka na zadanie ciągłości.
- Po głównej odpowiedzi Advanced memory dodaje **Chat summaries** dla wiadomości archiwalnych, których nie obejmuje jeszcze żadne podsumowanie. W czacie grupowym, w którym postacie odpowiadają po kolei, wszyscy, którzy czytali scenę, współdzielą jedno jej podsumowanie.
- Gdy aktywne podsumowania czytane przez jedną postać przekroczą 70% budżetu, zadanie **Updating continuity** (Aktualizowanie ciągłości) po odpowiedzi łączy je w jedno podsumowanie o mniej więcej połowie ich rozmiaru, używając modelu pomocniczego. Odpowiedź nigdy na to nie czeka. Podsumowanie, które nadal obejmuje bieżące wiadomości, czeka, aż te wiadomości opuszczą bieżące okno. Jeśli połączone podsumowanie nadal przekracza część przeznaczoną dla tej postaci, następna aktualizacja znów skraca je o połowę.
- Każde żądanie zawiera tylko twój **Combine prompt** (Prompt łączenia), jedną linię z prośbą o tekst mniej więcej o połowę krótszy oraz tekst podsumowania. Gdy tekst zawiera makra, takie jak `{{user}}`, ta linia prosi też o zachowanie ich w niezmienionej postaci. Tekst za długi na jedno żądanie jest wysyłany w częściach, a każda część jest skracana o połowę. Odpowiedź modelu pomocniczego może mieć długość tekstu plus 1 024 tokeny, najwyżej jednak 8 196 tokenów albo **Chat summary → Maximum output size**, jeśli ta wartość jest większa.
- Podsumowania czytane przez różne postacie są łączone w jedno, także te napisane przez ciebie. Prywatne części pozostają w swoich sekcjach `{{#if char == "Name"}}…{{/if}}`, dokładnie dla tych postaci, które je znały. Tekst czytany przez każdą grupę postaci jest skracany w osobnym żądaniu, bez swojego warunku, i wraca do wnętrza tego samego warunku. Kolejność grup odpowiada kolejności, w jakiej każda z nich pojawia się po raz pierwszy. Część krótsza niż 64 tokeny pozostaje bez zmian i nie trafia do żadnego żądania. Podsumowania używające innych makr pozostają bez zmian. Jeśli same wypełniają część przeznaczoną dla danej postaci, skróć je ręcznie albo zwiększ budżet. Zastąpione wpisy stają się nieaktywne, więc możesz je ponownie włączyć.
- Jeśli odpowiedź modelu pomocniczego zostaje ucięta po osiągnięciu limitu, jest pusta, nie jest krótsza albo dodaje makro lub jeśli wynik zmieniłby, kto może przeczytać daną część, podsumowania pozostają bez zmian, ale aktualizacja i tak dobiega końca. Te same podsumowania nie są wysyłane ponownie, dopóki któreś z nich się nie zmieni albo dopóki nie zmienisz modelu pomocniczego lub **Combine prompt**. **Resume processing** ponawia aktualizację, która zatrzymała się z powodu błędu.
- Prompt postaci pokazuje zakres wiadomości i daty podsumowania tylko na podstawie wiadomości, które ta postać widzi. Narrator, gdy odpowiada w pojedynkę, czyta każdą część jeden raz.

### Co zwraca przywoływanie

- Jedna sekcja **Recalled scenes** (Przywołane sceny) zawiera każde podsumowanie, a po nim jego fragment, jeśli istnieje, pod jednym nagłówkiem zakresu. Blok wskazuje obecny zakres bieżącej historii i numer ostatniej wiadomości użytkownika, żeby przeszłe wydarzenia nie zostały pomylone z bieżącą turą.
- Scena jest przywoływana tylko wtedy, gdy wszystkie jej wiadomości źródłowe są poza wysyłaną bieżącą historią. Zakresowe **Chat summaries** są pomijane, dopóki którakolwiek objęta nimi wiadomość jest w bieżącej historii. Pozostają zapisane i włączone. Uprawnione stałe podsumowania mają pierwszeństwo przed opcjonalnym przywoływaniem. Wszystkie wybrane podsumowania rezerwują miejsce przed jakimkolwiek fragmentem.
- Załączniki z ilustracjami i podpisy obrazów są pomijane w przywołanym tekście i nowych danych do podsumowań. Czytelne załączniki tekstowe pozostają.
- Przy wyłączonym trybie decyzyjnym przywoływanie odczytuje przygotowane wspomnienia. Embedding zapytania ma krótki limit czasu i w razie potrzeby przechodzi na dopasowanie tekstu. Dopasowanie tekstu nadaje większą wagę charakterystycznym słowom z twoich wiadomości wysłanych od ostatniej wypowiedzi odpowiadającej postaci. Najwięcej waży wymienione w nich imię. Imiona odpowiadających postaci i twojej persony nie mają takiej wagi, podobnie jak imię występujące w większości wspomnień. Nie dodaje to wywołania modelu.
- Przywoływanie działa tylko dla głównego generowania Roleplay. Wywołania agentów, ich ręczne ponowienia i przebiegi próbne go nie uruchamiają ani go nie otrzymują.
- Swipe'y wykorzystują najwcześniejszą zgodną pamięć zapisaną dla tej odpowiedzi. Swipe przywołuje ponownie, gdy od tamtej pory wcześniejsza scena, którą jego postać mogła przywołać, została zapisana, edytowana, włączona lub wyłączona. Kontynuacja odpowiedzi ponownie przywołuje wspomnienia, na podstawie tych samych wiadomości, na które odpowiadała odpowiedź. Zmiany historii, ustawień dostępu, podsumowań lub wspomnień unieważniają zapisane migawki.
- Edycja, swipe, ukrycie lub usunięcie wiadomości źródłowych powoduje ponowne sprawdzenie dotkniętej pamięci przed użyciem. Historyczna regeneracja korzysta tylko ze źródeł sprzed docelowej wiadomości.
- Raport pamięci pokazuje szacowany rozmiar kontekstu, wybraną granicę i przywołane źródła. Gdy nic nie zostało przywołane, podaje, czy nie było wcześniejszych scen, czy zabrakło miejsca, czy też nic nie okazało się istotne. Podgląd promptu używa przygotowanej pamięci i nie uruchamia wywołań modeli. Inspektor końcowego promptu pokazuje to, co trafiło do modelu.
- Gdy przywołana scena nie ma fragmentu, raport podaje powód: po podsumowaniach nie zostało miejsca albo żadnej z jej wiadomości nie można zacytować.

### Access memories for this chat

Otwórz je, żeby przeszukiwać ponumerowane podsumowania scen, sprawdzać ich ramy czasowe i odbiorców, edytować **Summary text** (Tekst podsumowania) albo czytać oryginały przez **Inspect source messages** (Sprawdź wiadomości źródłowe). Możesz wyłączać rekordy, użyć **Reindex** (Zindeksuj ponownie), eksportować i importować albo użyć **Delete all memories** (Usuń wszystkie wspomnienia), żeby zacząć przygotowanie od nowa, zachowując czat i ustawienia. Poprawki ręcznych podsumowań zostają zachowane i unieważniają zależną ciągłość. **Delete summary** (Usuń podsumowanie) na dole podsumowania usuwa je po potwierdzeniu podsumowania i odbiorców. Działa to też dla starszych wpisów **Continuity** (Podsumowanie ciągłości) i **Ongoing scene** (Podsumowanie trwającej sceny). Rutynowe przygotowanie nie odtwarza usuniętych podsumowań.

Żeby wykluczyć scenę z przywoływania, wyłącz jej rekord pamięci. Ukrycie dla określonej postaci nadal decyduje o tym, kto ma do niej dostęp. Globalne ukrycie nie usuwa jej z archiwum.

### Kto może przeczytać scenę

- Postać obecna podczas części sceny współdzieli dostęp do jej pamięci, nawet gdy niektóre wiadomości są przed nią ukryte. Scena bez dostępnych wiadomości źródłowych jest niedostępna. Wzmianka o nieobecnej postaci nie czyni jej uczestnikiem.
- Nowe podsumowania oznaczają widoczność wiadomości, opisują wspólne wydarzenia zwykłym tekstem i używają `{{#if character == "Name"}}…{{/if}}` dla prywatnych części. Jeśli zmieni się widoczność albo postać docelowa podsumowania, stare podsumowanie nie jest udostępniane postaciom z częściowym dostępem, dopóki ponownie nie przygotujesz tej sceny (**Fix** robi to dla każdej takiej sceny) albo nie sprawdzisz i nie zapiszesz jej warunków prywatności. Postać, która dołącza później, się nie liczy, chyba że widzi tylko część sceny. Starsze podsumowania wymagają jednego uruchomienia **Fix** po dołączeniu postaci. Postacie z dostępem do wszystkich wiadomości źródłowych nadal mogą przywołać scenę. Ręcznie poprawiony tekst nigdy nie jest po cichu przepisywany.
- Daty sceny są wspólne dla wszystkich przypisanych uczestników. Surowe fragmenty nigdy nie zawierają wiadomości ukrytych przed postacią ani szeptów. Podsumowanie z częściami tylko dla niektórych postaci nadal dostaje fragment, który cytuje tylko to, co dana postać widziała. Żeby wiadomość nie trafiła do pamięci postaci, ukryj ją przed tą postacią.
- W scalonym czacie grupowym przywoływanie obejmuje to, co pamięta co najmniej jedna postać. Scena lub prywatna część, której nie zna każda postać, jest oznaczana, na przykład "known only to Kaito". Fragment cytuje tylko wiadomości, które widziała każda postać pamiętająca scenę. Wspomnienia, których nie pamięta żadna postać, na przykład sceny dostępne tylko narratorowi, pozostają pominięte. W czatach grupowych, w których postacie odpowiadają po kolei, każda postać przywołuje tylko własne wspomnienia.

<a id="how-decision-recall-works"></a>

### Jak działa przywoływanie decyzyjne

- Zwykłe przywoływanie najpierw wstępnie wybiera do 24 podsumowań scen albo tyle, ile wynosi **Maximum recalled scenes**, jeśli to więcej. Wstępna lista łączy dopasowanie tekstu i embeddingi. Embeddingi porównują każdą scenę z najwyżej sześcioma twoimi wiadomościami wysłanymi od ostatniej wypowiedzi odpowiadającej postaci. Przy pierwszej odpowiedzi używana jest twoja najnowsza wiadomość. Dopóki embeddingów nie ma prawie każda scena, wstępna lista korzysta z rankingu zwykłego przywoływania. Do wstępnej listy trafia też scena następująca bezpośrednio po każdej z trzech najlepszych.
- Każde podsumowanie oceniane przez model zaczyna się od jednego wiersza: zakresu wiadomości, daty w fabule i tego, kto mówił. Model wybiera przydatne sceny, a potem ocenia do 12 najlepiej dopasowanych oryginalnych wiadomości z każdej wybranej sceny, żeby wybrać jej fragment. Środkiem fragmentu jest najlepiej dopasowana wiadomość, a pozostałe dopasowania wydłużają go aż do **Maximum messages per excerpt** (Maksymalna liczba wiadomości we fragmencie).
- Przy każdej nowej wiadomości model sprawdza też, czy fabuła przenosi się w inne miejsce lub czas, przechodzi do postaci, które są gdzie indziej, albo następuje po linii podziału sceny. Widzi trzy poprzednie wiadomości i ich autorów. Niepewne granice pozostawiają scenę otwartą. Prawidłowa decyzja może nie wybrać niczego.
- Limity czasu: każdy przebieg dostaje mniej więcej tyle, ile model potrzebuje na jedno pytanie, razy liczba pytań, plus połowa tej wartości, co najmniej 10 i najwyżej 25 sekund. Oba przebiegi razem dostają najwyżej 40 sekund na odpowiedź. Jeśli model nie może odpowiedzieć na wszystkie pytania w limicie czasu, ocenia mniej scen, zaczynając od najlepszych dopasowań. Każde żądanie jest krótkie, więc odpowiedzi, które nadejdą przed upływem limitu, nadal są wykorzystywane. W tym czasie odpowiedź pokazuje swój zwykły tekst zastępczy **Thinking…** (Myślenie…).
- Gdy jedno żądanie się nie powiedzie, przekroczy limit czasu albo jest zbyt duże, tylko te wspomnienia przechodzą na zwykłe przywoływanie, za scenami wybranymi przez model, a raport to odnotowuje. Brak połączenia albo przebieg bez żadnej odpowiedzi oznacza pełny powrót do rankingu wstępnej listy i dopasowania tekstu. Niedostępne decyzje o scenach przechodzą na standardowe sprawdzanie scen.
- W tym trybie również powstają embeddingi. Nowa podsumowana scena dostaje je od razu. Starsze sceny i te z embeddingami z innego modelu dostają je po odpowiedziach, po kilka naraz. **Reindex** tworzy wszystkie od razu.
- **Peek prompt → Decision diagnostics → Advanced memory activity** (Peek prompt, diagnostyka decyzji, aktywność Advanced memory) pokazuje zapisane wyniki ostatniego przywołania i sprawdzenia sceny: model, czas, oceny, wybrane wspomnienia lub początki scen, stan mechanizmu zastępczego i powód, dla którego scena nie ma fragmentu. Mieści do 128 wyników. To wcześniejsza aktywność, a nie przewidywania. Otwarcie panelu nie powtarza decyzji. Zgodne swipe'y wykorzystują zapisany wybór. Kontynuacja wybiera swoje wspomnienia od nowa.
- Konta decyzyjne u zewnętrznych dostawców dostają ograniczone partie mieszczące się w ich budżecie kontekstu. Zarządzane modele Open-Jev korzystają ze zmierzonego czasu na pytanie, a konto decyzyjne odpowiada razem na wszystkie pytania z jednego żądania, więc czas jest liczony raz na żądanie.

<a id="preset-placement"></a>

### Rozmieszczenie w presecie

Autorzy presetów mogą rozmieszczać te znaczniki treści za pomocą zwykłych ustawień kolejności sekcji, nazwy, roli i grupy:

| Znacznik | Treść |
| --- | --- |
| `chat_summary` | Kwalifikujące się stałe wpisy z Chat summaries. |
| `current_scene_summary` | Fragmenty źródłowe ze starszej części trwającej sceny. |
| `recalled_scenes` | Wszystkie wybrane podsumowania scen, każde, a po nim jego fragment. |

Każdy znacznik używa formatu presetu **XML**, **Markdown** lub **None** (Brak). Puste elementy niczego nie dodają. Położenie wyznacza pierwszy włączony znacznik. Elementy bez włączonego znacznika trafiają raz przed historię, więc starsze presety działają. Wybór znaczników w presecie oferuje tylko **Recalled scenes**. Stary znacznik `recalled_messages` jest aliasem, a włączony znacznik `recalled_scenes` ma pierwszeństwo. Te znaczniki są puste, gdy Advanced memory jest wyłączone.

### Ograniczenia

Przywoływanie jest wybiórcze, a podsumowania mogą pomijać niuanse. Zachowuj ważne poprawki w źródłowym zapisie czatu lub w edytorze podsumowań. Jeśli embeddingi zawiodą, nadal działa ograniczone przywoływanie tekstowe i poprawna ciągłość. Archiwum nigdy nie trafia do promptu w całości. Jeśli instrukcje lub załącznik nie mieszczą się w limicie, zmniejsz je albo zwiększ limit. Jeśli rezerwa odpowiedzi nie mieści się w całkowitym kontekście modelu, zmniejsz rozmiar wyniku albo wybierz model z większym kontekstem. Advanced memory zatrzymuje się, zamiast po cichu usuwać instrukcje.

Gdy tryb zaawansowany jest włączony, obsługuje całe przywoływanie, więc Standard Recall nie wstawia drugiej kopii. Zastępuje też zwykły harmonogram automatycznych podsumowań Roleplay w tym czacie. Wyłączenie go przywraca normalne ustawienia. Istniejące lorebooki i pobierani agenci zachowują własne zasady zakresu.

## Powiązane przewodniki

- [Memory recall i podsumowania czatu](memory.md)
- [Modele decyzyjne](../connections/decision-models.md)
- [Edytor presetów i menedżer promptów](../prompts/presets.md)
- [Tryb Roleplay: pierwsze kroki](../roleplay/getting-started.md)
- [Tryb Game mode: pierwsze kroki](../game/getting-started.md)
- [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md)
