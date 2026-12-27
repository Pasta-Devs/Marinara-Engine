# Łączenie czatu Conversation z czatem Roleplay lub Game

Połącz czat w trybie Conversation z czatem w trybie Roleplay lub Game, żeby oba dzieliły wspólny kontekst. W przypadku Roleplay wybierasz, czym jest czat Conversation: miejscem do rozmów o opowieści poza fabułą (OOC, czyli out-of-character) albo twoimi wiadomościami tekstowymi z postaciami wewnątrz fabuły.

Sekcja **Connected Chats** (połączone czaty) w panelu **Chat Settings** (ustawienia czatu) zawiera dwie różne funkcje. Połączenie **Connected Chats** łączy czaty jeden do jednego i tworzysz je ręcznie. **Cross-Chat Awareness** (świadomość innych czatów) nie wymaga połączenia: pozwala postaci pamiętać jej pozostałe czaty Conversation. Zobacz [Cross-Chat Awareness](#cross-chat-awareness).

## Jak działa połączenie

Połączenie łączy jeden czat Conversation z jednym czatem Roleplay lub Game. Każdy czat może mieć w danej chwili tylko jedno połączenie.

- Czat Conversation w każdej turze automatycznie czyta ostatnie wiadomości z połączonego czatu fabularnego, razem z jego bieżącą sceną z trackera World State (miejsce, godzina, data, pogoda). W przypadku Roleplay opcja [Szczegóły fabuły](#story-details) dodaje też dane o postaciach. Wyłącz ją, żeby pominąć zarówno scenę, jak i dane o postaciach.
- Postacie przekazują informacje w drugą stronę za pomocą poleceń. Zobacz [Przekazywanie informacji przez połączenie](#passing-information-across-the-link). Gdy połączenie jest częścią fabuły Roleplay, twoje nowe wiadomości również dołączają do tej fabuły. W przeciwnym razie czat fabularny nie odczytuje czatu Conversation.

## Podłączanie czatu Conversation do czatu Roleplay lub Game

Zanim zaczniesz: przygotuj oba czaty. Zobacz [Zarządzanie listą czatów](managing-chats.md).

1. Otwórz czat Conversation, a w nim panel **Chat Settings**. Zobacz [Panel **Chat Settings** – przegląd](chat-settings.md).
2. Otwórz sekcję **Connected Chats**.
3. Kliknij **Link to Roleplay or Game** (połączenie z czatem Roleplay lub Game).
4. Wyszukaj czat w oknie wyboru, a potem go kliknij.

Sekcja pokazuje wtedy nazwę i tryb połączonego czatu oraz mały przycisk rozłączenia. Kliknij nazwę, żeby otworzyć ten czat. Przy Roleplay pyta też, [czym jest czat Conversation](#out-of-character-or-part-of-the-story).

Jeśli to nie zadziałało: w oknie wyboru pojawiają się wyłącznie czaty, które nie są jeszcze połączone. Najpierw rozłącz ten drugi czat.

Jeśli wolisz zacząć od czatu Roleplay lub Game, otwórz w nim **Chat Settings → Connected Chats**, kliknij **Link to Conversation** (połączenie z czatem Conversation) i wybierz czat Conversation.

### Usuwanie połączenia

Otwórz **Chat Settings → Connected Chats** i kliknij przycisk rozłączenia (z etykietą **Disconnect**). To kasuje też oczekujące wpływy i zapisane notatki związane z tym połączeniem. Usunięcie czatu również go rozłącza.

<a id="out-of-character-or-part-of-the-story"></a>
## Poza fabułą albo część fabuły

Pod połączonym czatem sekcja **Connected Chats** pokazuje opcję **The Conversation is** (czat Conversation jest). Wybór jest taki sam w ustawieniach obu czatów, więc możesz go zmienić w każdym z nich:

- **Out of character** (poza fabułą): rozmawiasz o fabule z zewnątrz. Fabuła i czat Conversation pozostają rozdzielone: to, co tam piszesz, nie jest częścią fabuły, a wiadomości między tobą a postacią trafiają do czatów prywatnych. Nowe połączenie zaczyna się w ten sposób.
- **Part of the story** (część fabuły): ty i postacie piszecie do siebie wiadomości tekstowe w czacie Conversation, wewnątrz fabuły. Zobacz [Gdy połączenie jest częścią fabuły](#when-the-link-is-part-of-the-story).

Możesz to zmienić w dowolnej chwili. To, co zostało powiedziane, gdy czat Conversation był poza fabułą, po zmianie nadal pozostaje poza nią.

Niektóre połączenia zaczynają się inaczej albo nie dają wyboru:

- Czat prywatny połączony z Roleplay, z którego go otwarto, pozostaje częścią fabuły, bo już nią był.
- Połączenie z Game nie daje wyboru, podobnie jak trwająca scena.

<a id="count-the-roleplay-as-time-together"></a>

<a id="time-together"></a>
## Wspólny czas

**Time together** (wspólny czas) to przełącznik w sekcji **Connected Chats** czatu Conversation połączonego z czatem Roleplay lub Game. Pojawia się też w czacie prywatnym otwartym z Roleplay i wtedy liczy czas spędzony w tym Roleplay. Domyślnie jest wyłączony.

Gdy jest włączony, twój czas z postaciami w połączonym czacie liczy się w czacie Conversation jako czas z nimi:

- Wiadomości autonomiczne czekają, dopóki grasz w połączonym czacie. Nowa tura tam kończy trwającą serię wiadomości uzupełniających, tak jak zrobiłaby to odpowiedź w czacie Conversation. Czas, przerwy i dzienny limit pozostają bez zmian.
- Wiadomości autonomiczne nie mówią postaciom, że milczysz lub cię nie ma.
- **Last contact** na karcie obecności liczy też wiadomości postaci w połączonym czacie.

Działa tak samo, niezależnie od tego, czy czat Conversation jest poza fabułą, czy jest częścią fabuły.

<a id="when-the-link-is-part-of-the-story"></a>
## Gdy połączenie jest częścią fabuły

Czat Conversation to wtedy wiadomości tekstowe między tobą a postaciami z fabuły, a nie rozmowa o fabule z zewnątrz:

- Roleplay dostaje to, co przekazuje Conversation, jako wiadomości tekstowe, o których postacie wiedzą, a nie jako notatki poza fabułą.
- Roleplay nie oferuje swoim postaciom tagu `<ooc>`.
- Wiadomość prywatna z Roleplay, wysłana przez narratora albo przez ciebie poleceniem `/dm`, tymczasowo wiąże oba czaty. Pozostają związane przez maksymalnie 8 rund, a runda to twoja wiadomość i odpowiedzi na nią. Gdy czat przekaże coś poleceniem `[influence]` albo znów napiszesz w Roleplay, czaty pozostają związane jeszcze przez 2 rundy. Każde następne `[influence]` ponownie ustawia liczbę pozostałych rund na 2, ale łączna liczba nigdy nie przekracza 8. Następna wiadomość prywatna wiąże czaty na nowo.
- W tym czasie postacie z czatu Conversation kierują się czasem fabuły: godziną i datą z trackera World State w Roleplay albo tym, co pokazują jego ostatnie wiadomości. Prawdziwy zegar i dzisiejsze harmonogramy postaci nie trafiają do promptu. Postać, która według harmonogramu jest zajęta lub offline, odpowiada na twoją wiadomość bez czekania. Status, który ustawisz samodzielnie, nadal się liczy. Gdy powiązanie ustaje, prompt znów używa rzeczywistego czasu i harmonogramów. Godziny wiadomości w czacie, obecność i wiadomości autonomiczne zawsze pozostają w czasie rzeczywistym.
- Zegar obok imienia postaci u góry czatu Conversation pokazuje, że przy twojej następnej wiadomości obowiązuje czas fabuły. Wybierz imię, aby zobaczyć, która jest tam godzina i przez ile jeszcze rund to potrwa.
- Wiadomości tekstowe, które wymieniacie w tym czasie, dołączają do historii Roleplay przy twojej następnej turze tam, jako karta **Texts with**. To, o czym rozmawiacie potem, zostaje w czacie Conversation. Zobacz [Wiadomości tekstowe dołączają do fabuły](#texts-join-the-story).
- Postacie z czatu Conversation dowiadują się, że ich wiadomości tekstowe są częścią fabuły, i są zachęcane, żeby przekazywać poleceniem `[influence]` to, co jest w niej ważne.

Czat prywatny, który otworzył Roleplay (zobacz [Pisanie do postaci z fabuły](#text-a-character-from-the-story)), zawsze jest częścią fabuły.

<a id="what-the-other-chat-knows"></a>
## Co wie drugi czat

Połączony czat Conversation albo czat prywatny otwarty z Roleplay czyta przed każdą odpowiedzią ostatnie 20 wiadomości z Roleplay. Marinara przedstawia je jako zdarzenia: tekst narratora z osadzonymi w nim wiadomościami tekstowymi, które narrator wysłał, oraz wiersze w rodzaju "Ylli texted Raven privately" dla kart. Narracja fabuły dociera do każdego takiego czatu. Wiadomość tekstowa, odpowiedź albo coś przekazanego dociera tylko do czatu, w którym jedna z jego postaci to wysłała lub dostała, więc prywatna wiadomość do Raven nigdy nie pojawi się w czacie grupowym, w którym Raven nie ma. **Peek Prompt** pokazuje ten sam tekst, który jest używany przy tworzeniu odpowiedzi.

<a id="story-details"></a>
### Szczegóły fabuły

Przełącznik **Story details** (szczegóły fabuły) znajdziesz w sekcji **Connected Chats** obu połączonych czatów oraz w czacie prywatnym otwartym z Roleplay. Domyślnie jest włączony, więc czat Conversation zawsze otrzymuje poniższe informacje z Roleplay.

- **Scena.** Miejsce, godzina, data i pogoda z trackera World State.
- **Postacie.** Z ostatniego zapisu agenta [Character Tracker](../agents/built-in-agents.md#character-tracker) czat odczytuje nastrój i strój każdej postaci oraz to, czy jest teraz w scenie i gdzie się znajduje. Przy nieobecnej postaci widzi, gdzie i kiedy ostatnio pojawiła się w fabule.
- **Myśli i cele.** W czacie z jedną postacią oraz w grupie, w której każda postać odpowiada osobno (**Individual**), postać dostaje tylko własne myśli i cele. W trybie Merged (**Grouped** w czacie Conversation) powstaje jedna wspólna odpowiedź, więc prompt zawiera myśli i cele wszystkich postaci wraz z ich imionami. Gdy ponownie generujesz własną wiadomość, do promptu nie trafiają niczyje myśli ani cele.

W czacie Conversation poza fabułą wszystkie te dane są oznaczone jako część fabuły. Postacie wiedzą, co noszą, czują i myślą bohaterowie, których tam grają.

Gdy wyłączysz tę opcję, czat Conversation przestanie otrzymywać te dane, nawet jeśli później połączysz go z innym czatem Roleplay. Nadal dowiaduje się, co wydarzyło się w Roleplay, a przy odpowiedzi na wiadomość bezpośrednią nadal kieruje się czasem fabuły.

Cel pochodzi z własnego pola o nazwie **Goal** lub **Goals** na karcie postaci w trackerze. Do odczytania miejsca i godziny potrzebny jest tracker World State.

W czacie Conversation nie uruchamia się żaden tracker. Nie wymaga to dodatkowego żądania do modelu. Pola ukryte na karcie trackera lub wyłączone w ustawieniach agenta Character Tracker są pomijane. Gdy Character Tracker jest wyłączony w Roleplay, do czatu Conversation trafia tylko scena. Przy połączeniu z czatem Game ten przełącznik się nie pojawia.

<a id="cross-chat-awareness"></a>

### Funkcja Cross-Chat Awareness

Czat Conversation może też wiedzieć o innych czatach swoich postaci bez żadnego połączenia. **Cross-Chat Awareness** to przełącznik w sekcji **Connected Chats** czatu Conversation. Jego opis brzmi "Characters know what happens in their other chats". Kiedy postać występuje w kilku czatach Conversation, potrafi pamiętać to, co wydarzyło się w pozostałych, i o tym wspominać. Marinara dobiera te czaty po wspólnej postaci, a nie po wspólnym użytkowniku. Przełącznik jest domyślnie włączony.

W prompcie każdy wiersz z innego czatu podaje, kto mówił. Odpowiedź w czacie grupowym w trybie Merged jest dzielona na jeden wiersz na postać, karta **From** z Roleplay jest odczytywana jako treść narracji, a informacje przekazane w odpowiedzi poleceniem `[influence]` są oznaczone jako przekazane. Wiadomości ukryte przed postacią pozostają przed nią ukryte także w jej pozostałych czatach.

<a id="passing-information-across-the-link"></a>

## Przekazywanie informacji przez połączenie

Postacie zapisują te polecenia w swoich wiadomościach, a Marinara usuwa je z tekstu, który widzisz. Nie musisz nic robić. Tagi `<influence>` i `<note>` też działają.

| Polecenie | Co robi |
| --- | --- |
| `[influence]` | Jednorazowa wskazówka z czatu Conversation dla połączonego czatu fabularnego albo z czatu prywatnego dla Roleplay, który go otworzył. Wykorzystuje ją najbliższa odpowiedź fabuły. Roleplay zachowuje ją w historii tej odpowiedzi, więc jest dostępna także w późniejszych turach. Gdy połączenie jest częścią fabuły, historia zapisuje też, czy wskazówka pochodzi z prywatnych wiadomości tekstowych, czy z czatu grupowego. Jeśli wygenerujesz tę odpowiedź ponownie, użyje jej znowu, a jeśli odpowiedź się nie uda, dostanie ją następna. Game używa jej raz, gdy zaczyna się następna odpowiedź. |
| `[note]` | Zapisuje trwały fakt z czatu Conversation lub z czatu prywatnego w czacie fabularnym. Zostaje w prompcie czatu fabularnego w każdej turze, dopóki go nie usuniesz. |
| `<ooc>` | Pozwala postaci z czatu Roleplay wyjść z fabuły i odpowiedzieć w połączonym czacie Conversation. Marinara publikuje tam ten tekst. |

### Conversation Notes

Fakty zapisane poleceniem `[note]` pojawiają się w sekcji **Conversation Notes** (notatki z czatu Conversation) w panelu **Chat Settings** czatu fabularnego. Przy każdej notatce jest przycisk usuwania. **Clear all notes** (usunięcie wszystkich notatek) po potwierdzeniu usuwa je wszystkie i tej operacji nie da się cofnąć. Gdy nie ma żadnych notatek, sekcja informuje, że pojawią się w niej notatki zapisane poleceniem `[note]`.

<a id="texts-join-the-story"></a>
### Wiadomości tekstowe dołączają do fabuły

Gdy połączenie jest częścią fabuły, oraz w każdym czacie prywatnym otwartym przez Roleplay, wiadomości tekstowe po wiadomości prywatnej są traktowane jako zdarzenia w tej fabule, [dopóki oba czaty są ze sobą związane](#when-the-link-is-part-of-the-story). Twoja następna tura w Roleplay najpierw dodaje nowe wiadomości do jego historii:

- Każdy czat dostaje jedną kartę nad twoją wiadomością: **Texts with Raven**, **Private texts with Raven** dla czatu prywatnego albo **Texts in** i nazwę czatu dla grupy. Wiadomości tekstowe czekające w kilku czatach docierają wszystkie naraz. Narrator czyta wiadomości tekstowe słowo w słowo, a streszczenia i wspomnienia uwzględniają je jak resztę fabuły. Nie wymaga to dodatkowego zapytania do modelu.
- Karta zawiera najnowsze 20 wiadomości od ostatniej tury i podaje, ile wcześniejszych pominęła. Długie wiadomości są skracane.
- Inne wiadomości nie są dodawane do fabuły. Gdy postać przekaże coś z nich poleceniem `[influence]`, dodawane są też twoja wiadomość i odpowiedzi na nią, i nic więcej. Działa to także wtedy, gdy między twoją wiadomością a tą odpowiedzią była twoja tura w Roleplay.
- Za pierwszym razem dodawane są tylko wiadomości tekstowe nowsze niż ostatnia odpowiedź Roleplay, żeby stary czat nie zapełnił fabuły.
- Wiadomości tekstowe, które fabuła już pokazuje, nie są dodawane ponownie: wiadomość prywatna wysłana przez narratora, wiadomość wysłana przez `/dm` i odpowiedź na nią na karcie **Text from**. Wiadomości ukryte przed AI albo przed jedną z postaci Roleplay nie są dodawane.
- Karta zachowuje wiadomości tekstowe takimi, jakie były. Późniejsza edycja lub usunięcie wiadomości w czacie jej nie zmienia. Możesz usunąć kartę, a te wiadomości tekstowe nie wrócą.
- Ponowne wygenerowanie lub kontynuowanie odpowiedzi niczego nie dodaje; nowe wiadomości tekstowe czekają na twoją następną turę. Sceny i hostowane pokoje nie dostają karty.

Połączenie używane do rozmów poza fabułą nie dodaje do fabuły żadnych wiadomości tekstowych.

<a id="seeing-what-crossed-the-link"></a>
### Co przeszło przez połączenie

Karty pokazują, co wysłano z jednego czatu do drugiego. Każda ma przycisk **Open chat** (otwórz czat) prowadzący do drugiego czatu, a długi tekst ma **Show all** (pokaż wszystko). Gdy drugi czat zostanie usunięty, karta zostaje jako zapis, bez przycisku.

- **Text from Raven** w odpowiedzi Roleplay: wiadomość prywatna wysłana przez narratora, z obrazkiem Raven, pokazana tam, gdzie napisano ją w fabule. Dla grupy zawiera nazwę czatu (**Text from Raven in GalChat**), a dla czatu prywatnego brzmi **Private text from Raven**.
- **From** i nazwa Roleplay nad wiadomością prywatną w czacie Conversation: wiadomość z Roleplay, na którą odpowiada ta wiadomość prywatna.
- **Passed to** i nazwa Roleplay pod odpowiedzią w czacie Conversation: to, co ta odpowiedź przekazała poleceniem `[influence]`.
- **You texted Raven** w Roleplay, z którego ją wysłano: wiadomość tekstowa wysłana z fabuły przez **Text a character** lub `/dm`. Dla czatu prywatnego jest tam **privately**, w przeciwnym razie nazwa czatu, do którego trafiła.
- **Text from Raven** w Roleplay po twojej wiadomości: pierwsza odpowiedź Raven na nią, zatytułowana w ten sam sposób. Ponowne wygenerowanie tej odpowiedzi aktualizuje kartę.
- **Texted from** i nazwa Roleplay nad tą wiadomością tekstową w czacie Conversation: skąd ją wysłano, z **Open chat**, żeby tam wrócić.
- **From your texts with Raven** w Roleplay zaraz po ostatniej odpowiedzi narratora: to, co przekazał czat Conversation. Czat grupowy w trybie Merged jest wymieniony zamiast postaci, która odpowiedziała. Karta pojawia się, gdy tylko czat Conversation przekaże informacje. Twoja następna odpowiedź Roleplay jej używa.
- **Texts with Raven** w Roleplay nad twoją wiadomością: nowe wiadomości tekstowe z tego czatu. Zobacz [Wiadomości tekstowe dołączają do fabuły](#texts-join-the-story).

<a id="text-a-character-from-the-story"></a>
## Pisanie do postaci z fabuły

Żeby napisać do postaci bez opuszczania Roleplay, otwórz menu przycisku plusa obok pola wiadomości i wybierz **Text a character** (napisz do postaci) albo wpisz `/dm`. Wybierz, do kogo piszesz, i napisz wiadomość. Przy połączonym czacie Conversation lista zaczyna się też od **Everyone in the linked chat** (wszyscy w połączonym czacie): wiadomość trafia tam jak zwykła, a grupa odpowiada jak zwykle. Gdy wybierzesz jedną postać, a w połączonym czacie jest ich kilka, wiadomość zaczyna się od `@Name`, żeby ta postać odpowiedziała. **Send to** (wyślij do) pozwala wybrać **Linked chat** (połączony czat) albo **Private chat** (czat prywatny). Bez połączonego czatu Conversation albo gdy tej postaci w nim nie ma, wiadomość trafia do czatu prywatnego z nią, który Marinara tworzy za pierwszym razem.

Gdy połączony czat Conversation jest [poza fabułą](#out-of-character-or-part-of-the-story), wiadomości do jednej postaci zawsze trafiają do czatu prywatnego i nie ma **Send to**. Wiadomość do **Everyone in the linked chat** jest wtedy zwykłą wiadomością poza fabułą: grupa odpowiada tam jak zwykle, Roleplay nie pokazuje karty, a narrator jej nie czyta.

W przypadku każdej innej wiadomości:

- Wiadomość trafia do tego czatu jako twoja, pod kartą **From** z nazwą Roleplay i miejscem, w którym jest fabuła.
- Postać odpowiada od razu, nawet jeśli jej harmonogram mówi, że jest zajęta lub offline. Fabuła ma własny czas, więc odpowiedź pomija harmonogram postaci w czasie rzeczywistym i status, który on ustawia. Jeśli ustawisz postać na **Offline** poleceniem `/status`, też odpowie, jakby zajrzała do telefonu. W grupowym czacie Conversation odpowiada postać, którą wybrano: `@Name` kieruje grupę na nią. Na wiadomość do **Everyone in the linked chat** odpowiadają te postacie co zwykle.
- Roleplay nie odpowiada. Pokazuje kartę **You texted**, a narrator czyta wiadomość w swojej następnej turze.
- Pierwsza odpowiedź postaci pojawia się w Roleplay jako karta **Text from**. Zanim się pojawi, narrator otrzymuje przy tworzeniu swoich dwóch następnych odpowiedzi informację, że postać jeszcze nie odpowiedziała, żeby nie napisał jej odpowiedzi sam.
- Czat prywatny czyta ostatnie wiadomości i scenę Roleplay tak jak połączony czat Conversation. Jego postacie mogą przekazywać informacje z powrotem do tego Roleplay poleceniami `[influence]` i `[note]`, i tylko do niego, z tymi samymi kartami co w połączonym czacie. Późniejsze wiadomości tekstowe stamtąd dołączają do fabuły przy twojej następnej turze.
- Usunięcie karty **You texted** usuwa wiadomość w czacie, a usunięcie wiadomości usuwa kartę. Odpowiedź postaci i karta **From** zostają, ale karta **Text from** tej odpowiedzi też znika. Usunięcie odpowiedzi usuwa jej kartę **Text from**; usunięcie tej karty zostawia odpowiedź.

```text
/dm Raven "Running late, save me the window seat."
/dm private Raven Just between us.
/dm group Who wants to come hang out?
```

Przy `group` wiadomość trafia do wszystkich w połączonym czacie, bez wybierania postaci. Gdy ten czat jest poza fabułą, jest to tam zwykła wiadomość, a nie część fabuły.

<a id="switching-between-connected-chats"></a>
## Przeskakiwanie między połączonymi czatami

Gdy połączenie istnieje, w obu czatach pojawia się przycisk **Connected chat** (połączony czat, ikona podwójnej strzałki). Na komputerze zaczyna w prawym górnym rogu i można go przeciągać. Na telefonie otwórz menu **Chat tools** (narzędzia czatu) z trzema kropkami, otwórz **Connected chat** i wybierz **Switch to** (przełącz na) z nazwą drugiego czatu.

Żeby trzymać tę kontrolkę wewnątrz Chat Settings, wybierz **Put back in Chat Settings** (przeniesienie do Chat Settings). Pojawia się wtedy jako osobna sekcja **Connected chat**. Użyj przycisku wydzielania w tej sekcji, żeby znów zrobić z niej osobne okno.

## Pozostałe kontrolki w tej sekcji

- **Discord Mirror** (Lustro Discord): pole z tekstem zastępczym zaczynającym się od `https://discord.com/api/webhooks/`. Wklej URL webhooka, żeby kopiować wiadomości czatu na kanał w serwisie Discord. Zobacz [Kopiowanie wiadomości do serwisu Discord](../integrations/discord-mirror.md).
- **Allow Noodle references** (zezwolenie na odwołania do Noodle): pozwala osi czasu Noodle pobierać ostatnie wiadomości z tego czatu. Domyślnie jest wyłączony i pojawia się tylko wtedy, gdy zainstalowano Noodle.
- **Allow character DMs** (zezwolenie na wiadomości prywatne od postaci, w trybie Roleplay): pozwala postaci z czatu Roleplay rozpocząć z tobą, prosto z fabuły, nowy czat Conversation na wiadomości prywatne. Domyślnie jest wyłączony i działa nawet bez połączenia. Jeśli Roleplay jest połączony z czatem Conversation, który jest częścią fabuły, i postać w nim jest, wiadomość trafia tam zamiast tego. Pozostałe postacie piszą do ciebie na czacie prywatnym. Nad wiadomością karta **From** z nazwą Roleplay pokazuje wiadomość z Roleplay, na którą ona odpowiada. Postać czyta tę kartę jako kontekst z fabuły, a nie jako coś, co napisano w wiadomości prywatnej. Odpowiedź Roleplay pokazuje kartę **Text from** tam, gdzie wysłano wiadomość prywatną, a narrator pamięta o niej w kolejnych turach. Narrator może też wysłać wiadomość prywatną do czatu prywatnego z tą postacią zamiast do połączonego.

Gdy odpowiadasz na wiadomość prywatną postaci, czat Conversation dowiaduje się, że to pisanie wiadomości tekstowych i że spotkanie z tą postacią osobiście toczy się dalej w Roleplay. Postać przekazuje to, co z tych wiadomości wynika, poleceniem `[influence]`, gdy to polecenie jest włączone, zamiast zaczynać scenę przez `[scene]`. Plany z innymi postaciami w tym samym czacie nadal mogą zacząć scenę.

## Powiązane przewodniki

- [Tryb Conversation: pierwsze kroki](../conversation/getting-started.md): wiadomości autonomiczne i harmonogramy.
- [Tryb Roleplay: pierwsze kroki](../roleplay/getting-started.md): fabularna strona połączenia.
- [Peek Prompt: co dostało AI](peek-prompt.md): sprawdzanie, co jeden czat odczytał z drugiego.
- [Komendy slash](slash-commands.md): `/dm` i pozostałe komendy.
