# Wybór persony w czacie

Każdy czat ma własną personę, czyli kartę postaci, która cię reprezentuje. Możesz ją wybrać w panelu Chat Settings, podczas tworzenia czatu albo szybkim przełącznikiem obok pola wiadomości.

Zanim zaczniesz: utwórz personę. Zobacz [Persony](personas.md).

Wybór dotyczy tylko tego czatu, więc różne czaty mogą używać różnych person. Wybierz **None** (brak), żeby nie używać persony. AI nazywa cię wtedy "User" i nie dostaje żadnych szczegółów persony. Dotyczy to trybów Conversation, Roleplay i Game Mode.

## Szybkie przełączanie w otwartym czacie

To najszybszy sposób. Na komputerze przełącznik **Quick Persona Switcher** (szybki przełącznik person) to mały okrągły przycisk z awatarem obok pola wiadomości. Jego podpowiedź pokazuje nazwę persony albo napis **Quick Persona Switcher**, gdy żadna persona nie jest ustawiona. W otwartym menu wiersz **None** ma napis **No persona selected** (nie wybrano persony).

1. Kliknij przycisk z awatarem. Otwiera się menu o nazwie **Personas** (persony).
2. Kliknij personę, żeby przełączyć się od razu, albo kliknij **None**, żeby nie używać persony.

Persony są pogrupowane według folderów. Te bez folderu pojawiają się w grupie **Ungrouped** (bez grupy).

Na telefonie przełączanie person dzieli menu z przełączaniem połączeń. Dotknij strzałki **Quick Switcher** (szybki przełącznik) obok pola wiadomości, a potem otwórz zakładkę **Personas**. Zakładka **Connections** (Połączenia) jest w tym samym menu.

Przełączenie persony w trakcie czatu nie zmienia wcześniejszych wiadomości. Każda już wysłana wiadomość zachowuje personę, z którą ją wysłano.

## Z panelu Chat Settings

1. Otwórz **Chat Settings** (ustawienia czatu) przyciskiem w prawym górnym rogu czatu, chyba że przycisk przeniesiono w inne miejsce.
2. Znajdź sekcję **Persona**. Jej tekst pomocy zaczyna się od "Your persona defines who you are in this chat."
3. Kliknij **Choose Persona** (wybór persony). Gdy persona jest już ustawiona, przycisk ma napis **Change Persona** (zmiana persony). Wcześniej sekcja pokazuje napis "No persona selected."
4. Wyszukaj personę w oknie wyboru (tekst zastępczy **Search personas**) i ją kliknij.

Żeby wyczyścić wybór persony, kliknij X obok niej albo wybierz **None** w oknie wyboru.

Jeśli to nie zadziałało: możesz wybrać tylko te persony, które już utworzono. Najpierw utwórz personę albo użyj opcji **Create your persona** (utworzenie własnej persony) w oknie wyboru (zobacz [Player Setup](interactive-onboarding.md)).

W trybie Game Mode ta sekcja jest przedstawiona jako twoja drużyna w grze, ale nadal ma etykietę **Persona**.

<a id="color-your-name-in-messages"></a>

### Kolor imienia w wiadomościach

W czacie Roleplay sekcja **Persona** ma opcję **Color Persona Name in Text** (kolorowanie imienia persony w tekście). Nadaje ona imieniu persony, jej nazwie wyświetlanej w trybie Conversation oraz wpisom **Other names** (inne nazwy) w wiadomościach kolor imienia persony. Dopóki nie zmienisz tej opcji, dziedziczy ustawienie **Color Character Names in Text** (kolorowanie imion postaci w tekście) z sekcji **Characters** (postacie). Postać o tym samym imieniu zachowuje swój kolor. Żeby zobaczyć efekt, ustaw kolor imienia persony w sekcji **Colors** (kolory) edytora persony.

<a id="send-only-your-public-face"></a>

### Wysyłanie tylko publicznego wizerunku

W czacie Roleplay sekcja **Persona** ma też opcję **Send Public Face** (wysyłanie publicznego wizerunku). Włącz ją, żeby ukryć sekrety persony przed postaciami: każda odpowiedź dostaje wtedy imię persony i jej **Public Face** (publiczny wizerunek) zamiast pól **Description** (opis), **Personality** (osobowość), **Backstory** (historia postaci), **Appearance** (wygląd), **Scenario** (scenariusz) i **Example Dialogue** (przykładowy dialog). Twoje atrybuty RPG są nadal wysyłane. Opcja jest domyślnie wyłączona i ustawia się ją osobno w każdym czacie.

- Persona z pustym polem **Public Face** jest wysyłana w całości.
- Funkcja Impersonate nadal czyta pełną personę, bo model pisze wtedy w twoim imieniu.
- Agenci korzystają z własnego źródła **Persona**. Zobacz [Inne ustawienia](../agents/custom-agents.md#other-settings).
- Makra takie jak `{{persona}}` czy `{{personaBackstory}}` w presecie nadal wysyłają to, co wskazują. Opcja zmienia działanie znacznika **Persona** w presecie. Zobacz [Edytor presetów i menedżer promptów](../prompts/presets.md).

Co wpisać w polu **Public Face**, opisuje [Osobowość i historia](personas.md#personality--story).

## Podczas tworzenia czatu

Kreator konfiguracji New Chat ma pole **Your Persona** (twoja persona). Korzysta z tego samego okna wyboru z polem wyszukiwania i z opcji **None**. W kreatorze New Game Setup to pole nazywa się **Player's Persona** (persona gracza), a czat zachowuje ten wybór.

W czacie w trybie Roleplay lub Conversation okno wyboru może też oferować opcję **Create your persona**, która zadaje pytania z karty postaci i tworzy personę. Zobacz [Player Setup](interactive-onboarding.md).

## Granie jako postać

Żeby użyć karty postaci jako swojej tożsamości, włącz **Show characters in Persona pickers** (pokaż postacie w wyborze persony) w sekcji **Settings → Advanced → Message Tools** (ustawienia, zaawansowane, narzędzia wiadomości). Okna wyboru pokazują wtedy grupę **Play as a character** (granie jako postać) z listą twoich postaci.

## Powiązane przewodniki

- [Persony](personas.md)
- [Player Setup](interactive-onboarding.md)
- [Panel **Chat Settings** – przegląd](../chats/chat-settings.md)
