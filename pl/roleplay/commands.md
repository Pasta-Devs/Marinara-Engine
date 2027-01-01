# Komendy trybu Roleplay

Komendy to działania, które postać może samodzielnie podjąć w czacie w trybie Roleplay. Postać zapisuje komendę w odpowiedzi jako krótki tekst w nawiasach kwadratowych, na przykład `[illustrate: ...]`. Marinara odczytuje zawartość nawiasów, wykonuje działanie i ukrywa komendę w wiadomości. Używaj ich, gdy chcesz, żeby postacie pokazywały obrazy, odtwarzały dźwięki, zachowywały sekrety, ukrywały, kim ktoś jest, lub rozpoczynały walkę bez twojej prośby. Wszystkie są opcjonalne i początkowo wyłączone.

<a id="turn-on-a-command"></a>

## Włączanie komendy

1. Otwórz **Ustawienia czatu → Agenci** i rozwiń **Komendy**.
2. Włącz przełącznik **Komendy** na górze. Każda komenda w tej sekcji jest początkowo wyłączona.
3. Włącz wybrane komendy. Wyszarzona komenda pokazuje, czego jeszcze potrzebuje.

- **Ilustracje**, **Klipy wideo**: dodaj agenta Illustrator do tego czatu.
- **Walka**: dodaj agenta Combat do tego czatu.
- **Ścieżka dźwiękowa**: dodaj agenta Music DJ i włącz agentów.
- **Szept**: użyj czatu z jedną postacią lub czatu grupowego z generowaniem **Indywidualnie**.
- **Sygnały dźwiękowe**: odtwarzanie dźwięków z Zasobów gry nie wymaga niczego więcej. Żeby generować nowe dźwięki, wybierz konto muzyki i efektów dźwiękowych z włączonymi efektami dźwiękowymi.
- **Gallery pictures** (obrazy z galerii): obrazy z opisem w Galerii każdej postaci. Dostępnych jest do 20 najnowszych, z pominięciem emoji i naklejek. Zobacz [Opisywanie obrazów](../characters/galleries.md#describe-pictures).
- **Dokumenty**, **Artefakty HTML**, **Masks** (maski), **Osobiste notatki**, **Przypomnienia**, **Rzuty**, **Wiadomości prywatne**, **Przerwania**: nie wymagają niczego więcej.

**Rzuty**, **Walka**, **Dokumenty**, **Szept** i **Masks** pozwalają też wybrać, kto może ich używać: **Wszystkie** postacie lub tylko **Narrator**. Narratorem jest postać wybrana w polu **Postać narratora**. Może używać komend przeznaczonych tylko dla narratora i czytać notatki, przypomnienia, szepty i maski wszystkich.

Jeśli to nie zadziałało: wyszarzonej komendzie brakuje agenta lub odpowiedniego typu czatu. Przeczytaj wiersz pod jej przełącznikiem.

<a id="illustrations"></a>

## Ilustracje

Zanim zaczniesz: dodaj agenta Illustrator do czatu i włącz **Ilustracje**.

Postać może poprosić o obraz komendą `[illustrate: subject="..." characters="..."]`. Obraz korzysta z ustawień agenta Illustrator w czacie i pojawia się pod wiadomością.

Włącz **Renderuj w tekście**, żeby każdy obraz pojawiał się wewnątrz wiadomości, w miejscu komendy napisanej przez postać. Wybierz obraz, żeby zobaczyć jego prompt. Aby usunąć obraz, kliknij go prawym przyciskiem myszy lub przytrzymaj na telefonie i wybierz **Remove from message** (usuń z wiadomości). Ustawienie dotyczy tylko nowych obrazów. Nie zmienia obrazów tworzonych samodzielnie przez agenta Illustrator ani układu Visual novel.

Możesz też samodzielnie utworzyć ilustrację przez `/illustrate`. W trybie Roleplay wymaga to agenta Illustrator.

<a id="sound-cues"></a>

## Sygnały dźwiękowe

Włącz **Sygnały dźwiękowe**, żeby postać mogła odtwarzać krótkie dźwięki przez `[sound: description="..."]`. Marinara najpierw szuka pasującego efektu dźwiękowego w [Zasobach gry](../game/game-assets.md): wśród dźwięków początkowych, przesłanych i wcześniej wygenerowanych. Wyszukuje je tak jak tryb Game mode, według słów w nazwach folderów i plików, a także według znaczenia, gdy włączone jest [Dopasuj zasoby według znaczenia](../game/game-assets.md#match-assets-by-meaning).

**Źródło dźwięku** określa, co się dzieje, gdy żaden dźwięk nie pasuje:

| Opcja | Gdy żaden efekt dźwiękowy nie pasuje |
| --- | --- |
| **Biblioteka, potem generowanie** (domyślnie) | Marinara generuje nowy dźwięk przez **Konto efektów dźwiękowych** i zapisuje go w Zasobach gry, gdzie kolejne sygnały mogą go znaleźć. |
| **Tylko biblioteka** | Nic nie jest odtwarzane. Marinara niczego nie generuje, więc nie potrzebujesz konta. |

Jeśli to nie zadziałało: przy opcji **Tylko biblioteka** prześlij dźwięk, którego nazwa pliku opisuje jego zawartość, lub włącz **Dopasuj zasoby według znaczenia**.

<a id="artifacts-on-demand"></a>

## Artefakty na żądanie

Włącz **Artefakty HTML**, żeby narrator mógł stworzyć pojedynczy przedmiot ze świata opowieści, na przykład stronę księgi zaklęć, szyld, szkic na liście lub odczyt z terminala. Służy do tego komenda `[html: prompt="..."]`. Nie wymaga agenta. Możesz też poprosić o artefakt przez `/html <what you want>`.

Artefakt pojawia się po zakończeniu odpowiedzi w miejscu, w którym narrator umieścił komendę. W układzie Visual novel widać tylko znacznik. Jedna odpowiedź może utworzyć najwyżej 3 artefakty, a każdy wymaga osobnego żądania do modelu. Żądanie używa połączenia agenta **Immersive HTML**, jeśli jest ustawione, w przeciwnym razie domyślnego połączenia agentów, a następnie połączenia czatu. Ustawienie **Równoległe żądania** tego połączenia (w edytorze konta) określa, ile żądań działa naraz. Do prostej strony ze stylowaniem służą wbudowane rodzaje **Dokumenty**, które są bezpłatne i powstają natychmiast.

Narrator nie widzi kodu HTML artefaktu. W kolejnych turach widzi krótką wersję tekstową: czytelny tekst artefaktu i jeden wiersz opisujący jego wygląd. Otwórz znacznik "used html command" pod wiadomością, żeby przeczytać lub zmienić ten tekst albo usunąć artefakt, co usuwa go też z pamięci narratora. Jeśli utworzenie artefaktu się nie powiedzie, znacznik podaje przyczynę.

<a id="let-characters-start-a-fight"></a>

## Pozwól postaciom rozpoczynać walkę

Zanim zaczniesz: zainstaluj **Combat** z sekcji **Agenci → Agent organizer**, dodaj agenta **Combat** do tego czatu i włącz komendę **Walka**.

Postać może wtedy rozpocząć walkę przez `[combat]`, gdy scena przerodzi się w starcie. Agent Combat zaczyna śledzić starcie na podstawie bieżącej sceny. Przy włączonej komendzie agent Combat nie uruchamia się po każdej odpowiedzi. Uruchamia się tylko po komendzie `[combat]` lub w trakcie trwającego już starcia.

Wybierz **Kto może rozpocząć walkę**: **Wszystkie** postacie lub tylko **Narrator**. Nadal możesz samodzielnie rozpocząć walkę przez **Starcie**. Zobacz [Starcia bojowe (Roleplay)](combat-encounters.md).

<a id="whispers-and-secrets"></a>

## Szepty i sekrety

Włącz **Szept**, żeby używać prywatnych wtrąceń, sekretów i wizji wewnątrz odpowiedzi. Służy do tego komenda `[whisper: character="name" text="the secret"]`. Wskaż dokładnie jedną postać z czatu lub swoją personę. Tylko ta postać, narrator i nadawca otrzymują tekst w swoich promptach. Nadawcą jest postać, która szepcze, lub twoja persona, gdy używasz funkcji Impersonate. Marinara ignoruje szept z nieznanym lub niejednoznacznym imieniem, żeby sekret nie wyciekł.

- **Odkryj sekret** pokazuje szept na twoim ekranie. Zmienia tylko to, co widzisz, a nie wiedzę postaci. Szepty do twojej persony są widoczne od razu.
- Gdy głos czyta odpowiedź, szepcze to, co wyszeptano do twojej persony. Szepty do postaci nigdy nie są czytane na głos. Zobacz [Szepty do twojej persony](../media/tts-setup.md#whispers-to-your-persona).
- **Edytuj szept** pozwala zmienić tekst, a potem wybrać **Zapisz**. Żeby usunąć szept, wyczyść jego tekst i wybierz **Zapisz**. **Anuluj** pozostawia go bez zmian.
- Możesz napisać szept we własnej wiadomości, żeby szepnąć do jednej postaci. Taki sam zapis w nawiasach działa przy edycji wiadomości postaci lub narratora. Tekst może zajmować kilka wierszy i zachowywać cudzysłowy, na przykład `text=""I love you.""`.
- Wiadomość zawierająca tylko szept jest ukryta przed postaciami, które nie są jej odbiorcami.
- Jeśli użyjesz **Ukryj przed AI** dla niektórych postaci w wiadomości, odbiorca szeptu nadal otrzyma szept, ale bez reszty wiadomości.

Agenci też mogą czytać szepty:

- Czytają je ci agenci: Echo Chamber, trackery, Lorebook Keeper i Long-Term Memory. W czatach grupowych czyta je też kolejność odpowiedzi **Inteligentnie**, więc szept może sprawić, że dana postać odpowie jako następna.
- Każdy szept jest oznaczony jako prywatny i wskazuje odbiorcę. Agent może wykorzystać szept w swoim tekście, na przykład we wpisie lorebooka lub notatce trackera, a inne postacie mogą potem zobaczyć ten tekst.
- W hostowanym pokoju wieloosobowym agenci i kolejność odpowiedzi **Inteligentnie** nie otrzymują szeptów.
- Relationship Tracker i Memory Nag samodzielnie czytają czat i nie widzą szeptów.

<a id="hide-a-truth-behind-a-phrase"></a>
## Ukrywanie prawdy za określeniem

Włącz **Masks**, żeby postać lub narrator mogli coś przed tobą ukryć, na przykład kim jest nieznajomy albo co jest w pudełku, i z góry ustalić prawdę. Służy do tego komenda `[mask: show="a man in a green sweater" truth="Joe Smith"]`. Czytasz tylko określenie, jako część zdania. Późniejsze odpowiedzi dostają określenie i prawdę, więc historia pozostaje spójna. Maski działają w czatach z jedną postacią i w obu rodzajach czatów grupowych.

Kto dostaje prawdę w swoim prompcie:

- W czacie z jedną postacią lub przy generowaniu **Scalone (narrator)**: postać lub narrator, którzy odpowiadają.
- Przy generowaniu **Indywidualnie**: postać, która napisała maskę, narrator oraz postacie, które maska wymienia w `known="name, name"`. Marinara ignoruje imię, którego nie zna lub które pasuje do dwóch postaci. Wszyscy inni dostają tylko określenie.
- Twoja persona dostaje tylko określenie, gdy używasz **Impersonate** (pisania jako persona).

**Masked phrases** (zamaskowane określenia) pod przełącznikiem ustala, co widzisz:

| Opcja | Co widzisz |
| --- | --- |
| **Hidden** (ukryte, domyślnie) | Nic nie oznacza określenia i żadne powiadomienie nie mówi, że postać użyła maski. |
| **Spoiler** | Określenie ma kropkowane podkreślenie. Wybierz je, żeby przeczytać prawdę lub wybrać **Edytuj**. |

Żeby przeczytać, zmienić lub usunąć maskę, także przy **Hidden**:

1. Pod wiadomością otwórz **More actions** (więcej działań) i wybierz **Masks**. Gdy komenda jest włączona, każda wiadomość ma tę pozycję, więc nie zdradza ona maski.
2. Zmień tekst w polu **Truth** (prawda), a potem wybierz **Zapisz**. Przy generowaniu **Indywidualnie** możesz też włączyć postacie w sekcji **Who else knows the truth** (kto jeszcze zna prawdę).
3. Żeby zdjąć maskę, wybierz **Remove** (usuń). Określenie zostaje w wiadomości. Późniejsze odpowiedzi nie dostają już prawdy.

Możesz napisać maskę we własnej wiadomości lub podczas edycji dowolnej wiadomości. Gdy edytujesz wiadomość z maską, zostaw jej określenie w tekście. Jeśli je usuniesz lub zmienisz, maska też zniknie.

> **Uwaga:** Prawda może dotrzeć do ciebie inaczej. Postać może się wygadać w odpowiedzi. Agenci, którzy czytają szepty, na przykład trackery i Lorebook Keeper, czytają też maski, a ich teksty mogą zdradzić prawdę. [Peek prompt](../chats/peek-prompt.md) pokazuje cały prompt, razem z każdą prawdą.

Podsumowania czatu i [Advanced memory recall](../agents/advanced-memory.md) czytają tylko określenie. W hostowanym pokoju wieloosobowym goście i agenci też dostają tylko określenie.

## Notatki w grupie z generowaniem połączonym

Przy generowaniu **Scalone (narrator)** jedna odpowiedź oddaje głos wszystkim postaciom, więc narrator przechowuje wszystkie notatki i przypomnienia:

- Notatka bez wskazanej postaci należy do narratora i służy wątkom fabularnym, które chce zapamiętać. Jeśli wybrana jest **Postać narratora**, notatka należy do tej postaci.
- Narrator może też przechowywać notatkę dla jednej postaci, na przykład jej sekrety lub plany. W prompcie notatka jest oznaczona jako znana tylko tej postaci.
- Jeśli przełączysz grupę na generowanie **Indywidualnie**, każda notatka znów będzie należeć do swojego właściciela. Postać znów otrzymuje tylko własne notatki, a postać narratora nadal czyta wszystkie.

<a id="your-private-notes"></a>

## Twoje prywatne notatki

Włącz **Osobiste notatki**, a następnie napisz `[notes: content="your private note"]` we własnej wiadomości. Te notatki otrzymuje tylko narrator, bez innych postaci i wspólnych agentów. Użyj szczegółów komendy w wiadomości, żeby edytować lub usunąć notatkę. Jeśli postać zostanie wyłączona lub usunięta z grupy, narrator przestaje otrzymywać jej notatki. Ponowne włączenie postaci je przywraca.

Możesz też zachować notatkę przy pojedynczej wiadomości:

1. Wybierz **Zakładka, przypięcie lub notatka** pod wiadomością.
2. Wpisz tekst w polu **Prywatna notatka**. Domyślnie pozostaje prywatna i nie jest wysyłana do modelu.
3. Żeby udostępnić ją modelowi, włącz **Pokaż notatkę postaci narratora** i wybierz postać. Tylko ta postać otrzymuje notatkę obok tej wiadomości. Udostępnianie wymaga czatu z jedną postacią lub generowania grupowego **Indywidualnie**.

**Usuń notatkę** także kończy jej udostępnianie.

<a id="video-clips"></a>

## Klipy wideo

Zanim zaczniesz: dodaj agenta Illustrator do czatu i wybierz połączenie wideo w jego sekcji **Wideo scen**.

Włącz **Klipy wideo**, żeby postacie mogły prosić o krótki klip ważnej chwili przez `[video: subject="the moment" motion="what moves and how the camera moves" characters="names"]`. Model dostaje instrukcję, żeby preferować tę komendę zamiast `[illustrate]`, gdy w danej chwili ważny jest ruch. Klip zaczyna się od obrazu ustawionego w polu **Pierwsza klatka** agenta Illustrator (nowego obrazu agenta Illustrator, awatara lub sprite'a postaci albo bez obrazu). Gdy jest gotowy, odtwarza się w odpowiedzi. Postacie mogą prosić o klip tylko wtedy, gdy pozwala na to **Interwał generowania filmów**, a każdy klip wlicza się do limitu **Maks. liczba filmów na odpowiedź** (**Ustawienia → Obrazy i wideo → Generowanie wideo**).

<a id="character-interruptions"></a>

## Przerwania przez postacie

Włącz **Przerwania**, żeby postać mogła przerwać najnowszą wiadomość, gdy pasuje to do sytuacji. Służy do tego komenda `[interrupt: part="a verbatim phrase of at least three words"]`. Marinara znajduje tę frazę w wiadomości bezpośrednio poprzedzającej odpowiedź, ucina wiadomość po tej frazie i dodaje myślnik. Przerwana wypowiedź dialogowa zachowuje zamykający cudzysłów. Jeśli frazy nie ma lub występuje dwa razy, wiadomość pozostaje bez zmian.

Żeby odzyskać oryginał, otwórz informacje o komendzie w odpowiedzi i wybierz **Przywróć oryginalną wiadomość**. Ponowne generowanie najpierw przywraca cały oryginał, żeby nowa odpowiedź mogła zdecydować ponownie. Wybór istniejącego swipe'a stosuje jego przerwanie, chyba że oryginał został już przywrócony. Twoje późniejsze ręczne edycje są zachowywane.

## Powiązane przewodniki

- [Tryb Roleplay: pierwsze kroki](getting-started.md)
- [Starcia bojowe (Roleplay)](combat-encounters.md)
- [Agent Illustrator](../media/illustrator-agent.md)
- [Spis komend slash](../chats/slash-commands.md)
- [Wybór komend dostępnych dla postaci](../conversation/getting-started.md#choose-which-commands-a-character-can-use) (tryb Conversation mode)
