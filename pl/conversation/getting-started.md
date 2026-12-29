# Tryb Conversation: pierwsze kroki

Tryb Conversation to tryb czatu w stylu komunikatora: jedna postać lub kilka, pasek wpisywania i przewijana historia, jak w rozmowie z przyjacielem przez SMS-y. Nie ma w nim mistrza gry ani grafik scen. Postacie mogą też pisać do ciebie pierwsze, trzymać się tygodniowych harmonogramów, wysyłać selfie i grać w gry stołowe, a te funkcje istnieją tylko w tym trybie.

## Rozpocznij czat w trybie Conversation

Zanim zaczniesz: dodaj konto w panelu **Connections** (połączenia; zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md)) i miej co najmniej jedną postać. Persona, czyli karta postaci, która reprezentuje ciebie, jest opcjonalna (zobacz [Persony użytkownika: tworzenie i edycja](../characters/personas.md)).

1. Na pasku bocznym czatów otwórz zakładkę **CONVO** i kliknij **New conversation** (nowa rozmowa). Otwiera się kreator konfiguracji z czterema stronami.
2. Na pierwszej stronie, **Name & connection** (nazwa i połączenie), nazwij czat i wybierz konto, które pisze odpowiedzi.
3. Na drugiej stronie, **Prompt preset** (preset promptu), wybierz preset promptu trybu Conversation albo zostaw domyślny.
4. Na trzeciej stronie, **Persona & characters** (persona i postacie), wybierz swoją personę i jedną postać lub więcej. Karta z pytaniami do ciebie może tu zaoferować **Create your persona** (utworzenie własnej persony), a **Next** (dalej) otwiera jej pytania. Zobacz [Player setup](../characters/interactive-onboarding.md).
5. Na ostatniej stronie, **Automation** (automatyzacja), wybierz, ile postacie robią same (zobacz tabelę niżej).
6. Kliknij **Start chatting** (zacznij czatować).

Jedna postać tworzy czat prywatny. Dwie lub więcej tworzą czat grupowy, bez żadnego dodatkowego trybu. Zasady kolejności wypowiedzi opisuje [Czaty grupowe w trybach Conversation i Roleplay](../chats/group-chats.md).

Jeśli to nie zadziałało: przycisk **Start chatting** wymaga konta i co najmniej jednej postaci. Możesz zamknąć kreator i ustawić wszystko później w **Chat settings** (ustawienia czatu).

## Wybierz opcje automatyzacji

| Opcja | Domyślnie | Co robi |
| --- | --- | --- |
| **Autonomous messages** (wiadomości autonomiczne) | Włączona | Postacie piszą do ciebie pierwsze, gdy przez jakiś czas milczysz. |
| **Generate schedules** (generuj harmonogramy) | Wyłączona | Tworzy tygodniowy plan dnia dla każdej postaci. Widoczna tylko wtedy, gdy włączono **Autonomous messages**. |
| **Commands** (komendy) | Wyłączona | Główny przełącznik działań, które postać podejmuje sama. |

Włącz **Generate schedules**, a potem wybierz swoją strefę czasową w polu, które się pojawi. W **Chat settings** ten sam przełącznik nazywa się **Schedules**. Harmonogramy i limity odezwań opisuje [Harmonogramy postaci i wiadomości autonomiczne](schedules.md).

**Autonomous messages** i **Schedules** zmienisz później w **Chat settings → Autonomous messaging**, a **Commands** w **Chat settings → Agents**. Jeśli postacie piszą zbyt często, wyłącz **Autonomous messages** albo ustaw swoją obecność na **Do not disturb**.

<a id="choose-which-commands-a-character-can-use"></a>

## Wybierz, których komend może używać postać

Komendy to działania, które postać podejmuje sama. Nie wpisujesz ich. Po konfiguracji otwórz **Chat settings → Agents → Commands**. Główny przełącznik **Commands** steruje wszystkimi rodzinami komend: gdy jest wyłączony, żadna z nich nie działa.

Każda rodzina ma własny przełącznik. Wszystkie są na początku włączone z wyjątkiem **Videos** i **Gallery pictures**, które musisz włączyć samodzielnie. Rodziny należące do opcjonalnego agenta pokazują się dopiero po zainstalowaniu tego agenta w **Agents → Agent organizer**.

| Rodzina | Co może zrobić postać | Wymaga agenta |
| --- | --- | --- |
| **Schedule updates** | Zmienić swój aktualny status. | Nie |
| **Cross-post** | Wysłać wiadomość do innego czatu. | Nie |
| **Memories** | Tworzyć wspomnienia dla innych postaci. | Nie |
| **Scenes** | Rozpocząć scenę z pełnym zanurzeniem. Zobacz [Sceny](../roleplay/scenes.md). | Nie |
| **Influence** | Wpływać na połączony czat. | Nie |
| **Notes** | Zapisywać trwałe notatki dla połączonego czatu. | Nie |
| **Reactions** | Reagować na wiadomości plakietkami emoji. | Nie |
| **Gallery pictures** | Wysłać obraz z własnej galerii. | Nie |
| **Selfies** | Poprosić o wygenerowane selfie. | Illustrator |
| **Videos** | Wysyłać krótkie wiadomości wideo. | Illustrator |
| **Music** | Odtwarzać utwory przez aktywny odtwarzacz muzyki. | Music DJ |
| **Haptics** | Sterować podłączonymi urządzeniami haptycznymi. | Haptic Feedback |
| **Calls** | Zadzwonić do ciebie. | Calls |
| **Last Card** | Rozpocząć grę w Last Card lub ją przyjąć. | Last Card |
| **Chess** | Przyjąć wyzwanie do szachów. | Chess |
| **Poker** | Zasiąść do gry w Texas Hold'em. | Poker |
| **8-Ball Pool** | Rozstawić bile do gry w bilard. | 8-Ball Pool |
| **Tic-tac-toe** | Przyjąć wyzwanie do kółka i krzyżyka. | Tic-Tac-Toe |
| **Rock-paper-scissors** | Przyjąć partię. | Rock-Paper-Scissors |
| Inne gry, według nazwy gry | Rozpocząć daną grę lub przyjąć zaproszenie. | Dana gra, np. Blackjack lub Five Letters |

Informacje o **Influence** i **Notes** znajdziesz w [Łączenie czatu Conversation z czatem Roleplay lub Game](../chats/connected-chats.md). Ostatnia kolumna podaje agenta, którego trzeba zainstalować z **Agent organizer**.

Rodzina **Gallery pictures** pokazuje każdej postaci do 20 najnowszych obrazów z jej własnej galerii w formie ich opisów, a postać wybiera jeden z nich, gdy któryś pasuje. Obrazy bez opisu oraz obrazy oznaczone jako emoji lub naklejki nie są oferowane. Aby dodać opisy, zobacz [Opisz obrazy](../characters/galleries.md#describe-pictures).

<a id="your-presence-status"></a>

## Twój status obecności

Twoja obecność to kolorowa plakietka w stopce paska bocznego. Jest taka sama w każdym czacie. Kliknij ją, aby wybrać status:

| Status | Znaczenie |
| --- | --- |
| **Active** (aktywny) | Jesteś online. |
| **Idle** (bezczynny) | Jesteś nieobecny. |
| **Do not disturb** (nie przeszkadzać) | Zatrzymuje wiadomości autonomiczne. |
| **Invisible** (niewidoczny) | Ukrywa twój status przed modelami. |

Jeśli pozostajesz **Active** i przez 10 minut nic nie robisz, aplikacja ustawia **Idle**, a po twoim powrocie znów ustawia **Active**. Jeśli sam wybierzesz status, ta automatyczna zmiana zatrzymuje się, dopóki nie wybierzesz **Active** ponownie. Status **Idle** nie zatrzymuje odezwań postaci.

Obok plakietki jest pole statusu, które gdy jest puste, pokazuje "What's up?". Wpisz tam swoją bieżącą aktywność (do 120 znaków), aby postacie o niej wiedziały. Ostatnie wpisy pojawiają się w sekcji **Recent status** (ostatni status), więc możesz użyć ich ponownie.

<a id="react-and-get-notified"></a>

## Reaguj i otrzymuj powiadomienia

Użyj przycisku **Add reaction** (dodaj reakcję) przy wiadomości, aby zareagować emoji. Późniejsze odpowiedzi widzą twoją reakcję. Gdy komenda **Reactions** jest włączona, postacie mogą reagować na twoje wiadomości i na swoje nawzajem.

Gdy postać pisze w czacie, którego nie oglądasz, na krawędzi ekranu pojawia się dymek z awatarem. Kliknij go, aby otworzyć ten czat, albo kliknij jego X, aby go zamknąć. Na telefonie kilka dymków zwija się w jedną grupę, którą można stuknąć.

## Warto wiedzieć

Czat w trybie Conversation nie używa pola **First message** karty postaci ani jej kolorów **Dialogue highlight color** i **Message box color**. Kolor **Name display color** nadal koloruje imię nad każdą wiadomością. Zobacz [Gdzie widać ustawione kolory](../characters/colors-and-stats.md#where-your-colors-show).

## Rozwiązywanie problemów

| Objaw | Rozwiązanie |
| --- | --- |
| Postacie piszą zbyt często | Wyłącz **Autonomous messages**, ustaw **Do not disturb** albo oznacz więcej godzin jako nieobecność w [harmonogramach](schedules.md). |
| Jedna postać odpowiada na wszystko w grupie | Ustaw, kto się odzywa, w [czatach grupowych](../chats/group-chats.md). |
| Postać zapomina wcześniejszy czat | Użyj modelu z większym oknem kontekstu (ile tekstu model czyta naraz) albo dodaj kluczowe fakty do wpisu lorebooka. |
| Selfie nie przypomina postaci | Zobacz [Selfie](selfies.md). |

Więcej pomocy: [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md).

<a id="related-features"></a>

## Powiązane przewodniki

- [Selfie](selfies.md): postacie wysyłają wygenerowane zdjęcia samych siebie.
- [Rozmowy audio i wideo w trybie Conversation](calls.md)
- [Gry stołowe w trybie Conversation](table-games.md): rozpocznij grę poleceniem `/lastcard`, `/chess`, `/poker`, `/8ball`, `/tictactoe` lub `/rps`.
- [Harmonogramy postaci i wiadomości autonomiczne](schedules.md)
- [Profile w trybie Conversation mode (nazwa wyświetlana, About me, zachowanie)](profiles.md)
- [Własne emoji, naklejki i GIF-y](emoji-stickers-gifs.md)
- [Sceny: odgałęzienie Roleplay](../roleplay/scenes.md): rozpocznij krótką scenę Roleplay z czatu.
- [Łączenie czatu Conversation z czatem Roleplay lub Game](../chats/connected-chats.md)
