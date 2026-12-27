# Zarządzanie listą czatów

Panel **Czaty** zawiera wszystkie twoje czaty. Służy do zakładania, wyszukiwania, sortowania, porządkowania i usuwania czatów. Żeby go otworzyć, kliknij **Czaty** na górnym pasku. Jeśli nie widzisz tego przycisku, najpierw otwórz **Więcej**.

Na komputerze **Czaty** otwierają się w pasku bocznym, w tym samym miejscu co **Postacie** i pozostałe panele. Widać tylko jeden panel naraz: otwarcie panelu zastępuje **Czaty**, a kliknięcie **Czaty** je przywraca. Pasek boczny jest po prawej, chyba że ustawisz opcję **Strona paska bocznego** na **Lewa** (zobacz [Ustawienia wyglądu](../appearance/appearance-settings.md#other-app-style-controls)). Na telefonie lub tablecie panel otwiera się na pełnym ekranie.

Na komputerze panel **Chats** (Czaty) może też unosić się we własnym oknie obok czatu, żeby pozostać otwarty, gdy inny panel zajmuje pasek boczny: kliknij **Float Chats** (pływające okno czatów) w jego nagłówku albo wyciągnij nagłówek. Czat wybrany w oknie otwiera się za nim, a okno pozostaje otwarte. Zobacz [Pływające okno panelu obok twojej pracy](windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Lista czatów i zakładki trybów

U góry panelu są trzy zakładki trybów. Każda zakładka pokazuje tylko czaty z danego trybu.

| Zakładka | Tryb |
| --- | --- |
| **CONVO** | Conversation: czat w stylu komunikatora. |
| **RP** | Roleplay: scena z postaciami i śledzeniem stanu świata. |
| **GM** | Game: gra RPG dla jednego gracza prowadzona przez AI. |

Każdy wiersz pokazuje nazwę czatu i awatary jego postaci. W czatach w trybie Conversation kolorowa kropka na awatarze pokazuje status postaci. Czerwona plakietka to liczba nieprzeczytanych wiadomości. Wiersz z małą ikoną gałęzi i liczbą to czat z kilkoma gałęziami, zebranymi w jednym wierszu. Zobacz [Gałęzie czatu](branches.md).

## Zakładanie czatu

Zanim zaczniesz: dodaj co najmniej jedno konto w **Connections** (Połączenia). Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

1. Kliknij zakładkę wybranego trybu.
2. Dotknij **Add** (Dodaj, przycisk **+**) u góry panelu.

Marinara tworzy czat i go otwiera. Obok otwierają się panel **Chat Settings** (ustawienia czatu) i kreator konfiguracji. Czat startuje z nazwą **New Conversation**, **New Roleplay** albo **New Game**. Jeśli dla trybu Conversation lub Roleplay zapisano domyślny profil ustawień oznaczony gwiazdką, Marinara stosuje go do nowego czatu. Zobacz [Profile ustawień](settings-profiles.md).

Jeśli to nie zadziałało: gdy nie ma zapisanego konta, zamiast czatu otwiera się okno **Add account** (dodanie konta). Wybierz usługę, kliknij **Connect** (połącz), a potem wybierz model. Pełny opis krok po kroku znajdziesz w przewodniku [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

## Importowanie czatu

**Import / Export** (import / eksport) u góry panelu otwiera okno **Import / Export Chats** (import / eksport czatów). Importuje ono czaty `.jsonl` z aplikacji SillyTavern lub Marinara albo archiwum `.zip` z takimi czatami i eksportuje czaty jako jeden plik `.zip`. Zobacz [Import czatu jako nowego czatu](export-import.md#import-a-chat-as-a-new-chat) i [Eksport kilku czatów naraz](export-import.md#export-several-chats-at-once).

## Zmiana nazwy czatu

Nazwa czatu jest tylko dla ciebie. Nie trafia do modelu.

1. Otwórz czat, a potem panel **Chat Settings**.
2. W sekcji **Chat Name** (nazwa czatu) kliknij bieżącą nazwę.
3. Wpisz nową nazwę, a potem naciśnij <kbd>Enter</kbd> albo kliknij znak zaznaczenia.

Jak otworzyć ten panel, opisuje [Panel **Chat Settings** – przegląd](chat-settings.md).

<a id="delete-a-chat"></a>
## Usuwanie czatu

1. Dotknij przycisku kosza w wierszu czatu. Na komputerze pojawia się on po najechaniu kursorem na wiersz.
2. W oknie **Delete chat** (usunięcie czatu) kliknij **Delete** (usuń).

Usunięcie jest nieodwracalne. Zatrzymuje też odpowiedź, która wciąż się pisze w tym czacie.

Jeśli czat ma kilka gałęzi, okno podaje ich liczbę i oferuje **Delete This Branch Only** (usunięcie tylko tej gałęzi) albo **Delete All N branches** (usunięcie wszystkich N gałęzi). Zarządzanie gałęziami bez usuwania czatu opisuje sekcja [Usuwanie gałęzi](branches.md#delete-a-branch).

O tych oknach decyduje ustawienie całej aplikacji **Confirm before deleting** (potwierdzanie przed usunięciem). Domyślnie jest włączone. Znajdziesz je w **Settings → General** (ustawienia, ogólne).

## Foldery czatów

Foldery grupują czaty w obrębie jednej zakładki trybu.

1. Otwórz zakładkę, która ma co najmniej jeden czat. Dopiero wtedy pod zakładkami pojawia się **New Folder** (nowy folder).
2. Kliknij **New Folder**. Folder dostaje nazwę **unnamed** (a kolejne **unnamed 2**, **unnamed 3**).

| Cel | Co zrobić |
| --- | --- |
| Zmiana nazwy folderu | Kliknij go dwukrotnie albo dotknij dwukrotnie, albo ustaw na nim fokus i naciśnij <kbd>F2</kbd>. Pusta nazwa jest ignorowana. |
| Usunięcie folderu | Kliknij przycisk kosza w wierszu folderu. Gdy folder zawiera czaty lub foldery, pojawia się okno **Delete folder** (usunięcie folderu). Czaty przechodzą do folderu nadrzędnego albo na poziom główny i nie są usuwane. |
| Utworzenie folderu w folderze | Kliknij **New subfolder** (nowy podfolder) w wierszu folderu. Foldery można zagnieżdżać do sześciu poziomów: zobacz [Foldery w folderach](../characters/library-organization.md#folders-inside-folders). |
| Przeniesienie folderu do innego | Przeciągnij go na nazwę innego folderu albo kliknij **Move folder** (przeniesienie folderu) w jego wierszu. |
| Zmiana kolejności folderów | Przeciągnij folder w górę lub w dół. Menu sortowania przełącza się na **Custom** (własna). |
| Przeniesienie czatu do folderu | Przeciągnij wiersz czatu na folder. Na ekranie dotykowym najpierw naciśnij i przytrzymaj czat przez mniej więcej pół sekundy. |
| Wyjęcie czatu z folderu | Przeciągnij go na pusty obszar pod folderami. |

Gdy zaznaczonych jest kilka czatów, przeciągnięcie jednego przenosi całe zaznaczenie. Czaty spoza folderów są wypisane pod folderami.

## Wyszukiwanie, sortowanie i filtrowanie

### Wyszukiwanie czatu po nazwie

Każda zakładka ma pole wyszukiwania. Jego tekst zastępczy to **Search conversations**, **Search roleplays** albo **Search games**. Wpisz słowo. Wyszukiwanie dopasowuje nazwy czatów, tagi i imiona postaci, ale nie treść wiadomości.

### Wyszukiwanie wiadomości we wszystkich czatach

1. Dotknij **Search all chats** (przeszukiwanie wszystkich czatów), przycisku obok menu sortowania.
2. Wpisz szukane słowa.

Wyszukiwanie obejmuje każdy czat i może filtrować po trybie, postaci, nadawcy i dacie.

Menu sortowania **Sort chats** (sortowanie czatów) ma takie opcje:

| Opcja | Kolejność |
| --- | --- |
| **Custom** | Twoja kolejność folderów. |
| **Manual order** (kolejność ręczna) | Czaty w kolejności, w jakiej je przeciągniesz. Z klawiatury ustaw fokus na czacie i naciśnij <kbd>Alt</kbd>+<kbd>Up</kbd> albo <kbd>Alt</kbd>+<kbd>Down</kbd>. |
| **Recent** (ostatnie) | Najpierw ostatnio aktywne. To opcja domyślna. |
| **Newest** (najnowsze) | Najpierw ostatnio utworzone. |
| **Oldest** (najstarsze) | Najpierw najstarsze. |
| **A-Z** i **Z-A** | Według nazwy. |

Gdy którykolwiek czat w zakładce ma tag, pojawia się przycisk **Tags (N)** (tagi, N). Kliknij go, żeby otworzyć listę tagów:

- Kliknij tag, żeby pokazać tylko czaty, które go mają. Kliknij ponownie, żeby zamiast tego ukryć czaty z tym tagiem (tag jest wyświetlany jako **− tag**). Trzecie kliknięcie usuwa go z filtra.
- Przy kilku tagach wybierz **Any (OR)** (dowolny, LUB), żeby pokazać czaty z dowolnym z nich, albo **All (AND)** (wszystkie, ORAZ), żeby pokazać czaty ze wszystkimi.
- Kliknij **Clear** (Wyczyść), żeby usunąć wszystkie filtry tagów.

Ten panel nie pozwala dodawać tagów do czatu.

<a id="selecting-multiple-chats"></a>
## Zaznaczanie wielu czatów

1. Kliknij **More actions** (Więcej działań, przycisk **⋯** obok menu sortowania), a potem **Select chats** (Zaznacz).
2. Kliknij każdy czat, który chcesz zaznaczyć. Zamiast się otwierać, wiersze pokazują pole wyboru.
3. Użyj paska na dole, który pokazuje liczbę zaznaczonych czatów.

**Export** pobiera zaznaczone czaty jako jeden plik `.zip` z plikami `.jsonl` (zobacz [Eksport kilku czatów naraz](export-import.md#export-several-chats-at-once)). **Delete** prosi o potwierdzenie w oknie **Delete Chats**, a potem je usuwa. **Move** umieszcza je w wybranym folderze. Aby wyjść z trybu zaznaczania, kliknij **Done** (Gotowe) na pasku albo wybierz **More actions → Cancel selection** (Więcej działań → anulowanie zaznaczenia). Zmiana zakładki też czyści zaznaczenie.

<a id="applying-a-profile-to-several-chats"></a>
### Zastosowanie profilu do wielu czatów

W zakładkach Conversation i Roleplay przycisk **Profile** (profil) stosuje [profil ustawień](settings-profiles.md) do każdego zaznaczonego czatu. Wybierz **Default** (domyślny), aby przywrócić im ustawienia domyślne, co wyłącza wiadomości autonomiczne. Świadomość innych czatów jest domyślnie włączona, więc zastosowanie opcji **Domyślny** pozostawia ją włączoną. Aby wyłączyć obie funkcje w wielu czatach naraz, zapisz profil z obiema wyłączonymi i zastosuj go.

1. Zaznacz czaty, a potem kliknij **Profile**.
2. Wybierz profil z listy.
3. Potwierdź w oknie dialogowym.

Czaty przejmują ustawienia profilu i od tej chwili go używają. Ich wiadomości, postacie, model, preset promptu i persona zostają bez zmian. Aby przełączyć też model, preset promptu i personę na te z profilu, zaznacz przed potwierdzeniem pole **Also switch their Model, prompt preset and persona to the profile's**. Lorebooki profilu są dodawane do każdego czatu.

Jeśli czatu nie da się zmienić, pozostaje on zaznaczony, a komunikat podaje, ile czatów zmieniono, żeby można było spróbować ponownie.

## Ostatnie czaty na ekranie startowym

Ekran startowy ma widget **Recent Chats** (ostatnie czaty) z twoimi najnowszymi czatami. Każdy czat pokazuje swoją nazwę, plakietkę trybu i ostatnią wiadomość. Kliknij czat, żeby go otworzyć. Gdy nie ma czatów, widget pokazuje napis **Your chats will show here**. Zobacz [Widgety ekranu głównego](../home/welcome.md#home-widgets).

## Powiązane przewodniki

- [Eksport i import czatów](export-import.md): formaty plików, import i eksport zbiorczy.
- [Gałęzie czatu](branches.md): grupy gałęzi i usuwanie gałęzi.
- [Profile ustawień](settings-profiles.md): profile, które możesz zastosować do wielu czatów.
- [Okna, panele i układy](windows-and-layouts.md#float-a-panel-beside-your-work-computer): otwieranie panelu **Chats** w osobnym oknie.
