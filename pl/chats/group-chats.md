# Czaty grupowe w trybach Conversation i Roleplay

Czat grupowy to każdy czat Conversation lub Roleplay z co najmniej dwiema postaciami. Tryb Game Mode ma zamiast tego własny system drużyny.

Nie ma osobnego przycisku "czat grupowy". Czat staje się grupowy, gdy dodasz do niego drugą postać. Czat grupowy to nie **Folder** (folder, zapisana lista postaci do wielokrotnego użytku) ani **Chat Branch** (gałąź czatu, alternatywna wersja jednego czatu).

## Tworzenie czatu grupowego

1. W panelu **Chats** (czaty) otwórz zakładkę wybranego trybu i kliknij **Add** (Dodaj, przycisk **+**).
2. Otworzy się kreator konfiguracji. W kroku **Persona & Characters** (persona i postacie) kliknij pole postaci. Otworzy się okno wyboru z wyszukiwaniem i twoimi folderami.
3. Kliknij co najmniej dwie postacie, żeby je dodać.
4. Zakończ kreator, aby otworzyć czat.

W trybie Conversation etykieta nad polem brzmi **Who do you want to message?** (Do kogo chcesz napisać?), a po wybraniu drugiej postaci **Group Chat · N members** (czat grupowy · N uczestników). Jeśli nie zmienisz nazwy czatu, Marinara nazwie go imionami postaci, na przykład "Alice, Bob, Carol".

Liczba postaci nie ma sztywnego limitu. Więcej postaci oznacza dłuższy prompt (tekst, który Marinara wysyła do AI) i wyższy koszt jednej odpowiedzi, więc dodawaj tylko te postacie, których scena potrzebuje.

Aby dodać naraz cały folder, kliknij **Add all** (Dodaj wszystkie) w wierszu folderu w oknie wyboru. Postacie już obecne w czacie są pomijane. Zobacz [Organizacja biblioteki postaci](../characters/library-organization.md). Wiersz **Random** (losowo), oznaczony **Dice pick** (losowanie kością), dodaje jedną losową postać, której jeszcze nie ma w czacie.

## Zarządzanie uczestnikami

Otwórz **Chat Settings** (ustawienia czatu) i znajdź sekcję **Characters**. Nie ma jej w trybie Game Mode. Każdy wiersz uczestnika ma awatar, imię, uchwyt przeciągania, ikonę oka i ikonę kosza.

| Cel | Co zrobić |
| --- | --- |
| Dodanie postaci | Kliknij **Add Character** (dodanie postaci) i wyszukaj postać. |
| Dodanie folderu | Kliknij **Add Character**, a potem **Add all** (dodanie wszystkich) w wierszu folderu. |
| Zmiana kilku postaci naraz | Kliknij **Add Character**. Obecni uczestnicy czatu są zaznaczeni. Kliknij imię, żeby dodać lub usunąć postać. |
| Otwarcie pełnej karty uczestnika | Kliknij imię uczestnika (podpowiedź **Open character card**). Panel **Chat Settings** zamyka się i otwiera się karta postaci. |
| Usunięcie postaci | Kliknij ikonę kosza z podpowiedzią **Remove from chat**. |
| Zmiana kolejności | Przeciągnij uchwyt z podpowiedzią **Drag to reorder**. Przy kolejności **Sequential** postacie odpowiadają w tej kolejności. |
| Czasowe wyłączenie | Kliknij oko z podpowiedzią **Disable in chat**. Kliknij ponownie, aby włączyć postać (podpowiedź **Enable in chat**). |

Wyłączona postać zostaje na liście, ale nie bierze udziału w żadnej odpowiedzi. Jej karta nie trafia do modelu i nie da się jej wybrać jako mówiącej. Jeśli wyłączysz wszystkie postacie, Marinara traktuje je wszystkie jako aktywne, więc odpowiedź nigdy nie jest pusta. To ustawienie zapisuje się osobno dla każdego czatu i nie wpływa na inne czaty. W grupie Roleplay w trybie Merged może go ustawiać za ciebie [Automate active characters](#automate-active-characters-merged-only).

<a id="choose-who-speaks"></a>
## Kto zabiera głos

Otwórz **Chat Settings → Group Chat** (ustawienia czatu, czat grupowy). Ta sekcja pojawia się tylko wtedy, gdy w czacie są co najmniej dwie postacie. Oba tryby korzystają z tego samego przełącznika **Mode** (tryb).

- Jedna odpowiedź mówi głosem wszystkich postaci. W trybie Roleplay ta opcja to **Merged (Narrator)** (odpowiedź scalona z narracją), a w trybie Conversation **Grouped** (grupowo). Jest domyślna. W trybie Roleplay narrator to głos opisujący scenę i jest częścią tej samej odpowiedzi.
- **Individual** (osobno) daje każdej postaci własną odpowiedź.

Zmiana trybu nigdy nie zmienia tekstu zapisanych odpowiedzi. W trybie Roleplay odpowiedź **Merged (Narrator)** po przełączeniu na **Individual** nadal należy do narratora: w czacie, w eksportach i w tym, co czyta model. Scalone odpowiedzi sprzed wersji 2.5.2 nie zawierają informacji, że mówił narrator, więc **Individual** pokazuje je pod imieniem pierwszej postaci. Dopóki czat jest ustawiony na **Merged (Narrator)**, pokazuje każdą odpowiedź jako odpowiedź narratora, także te, które postacie napisały w trybie **Individual**. Aby poprawić pojedynczą odpowiedź, użyj opcji [Change speaker](messages.md#change-who-said-a-message) (zmiana mówiącego).

W trybie Conversation przełączenie na **Individual** pokazuje ostrzeżenie **Individual replies can use many tokens**. Każda odpowiadająca postać to osobne zapytanie do modelu, a duże grupy z funkcją Autonomous Messaging szybko zużywają tokeny.

### **Color Dialogues** (Roleplay, tylko przy **Merged**)

**Color Dialogues** (kolorowe dialogi) jest domyślnie wyłączone. Po włączeniu kwestie każdej postaci mają jej własne kolory z sekcji **Colors** (kolory) w edytorze postaci. W grupie Conversation kwestie same dostają kolory mówiących i nie ma przełącznika.

<a id="response-order-individual-only"></a>
### **Response Order** (tylko przy **Individual**)

Gdy **Mode** ma wartość **Individual**, pojawia się **Response Order** (kolejność odpowiedzi). Domyślna jest kolejność **Sequential**.

| Kolejność | Co się dzieje |
| --- | --- |
| **Sequential** | Postacie odpowiadają po kolei, zgodnie z kolejnością listy **Characters**. W trybie Conversation postacie offline są pomijane. |
| **Smart** | Krótkie, ukryte wywołanie modelu wybiera, kto odpowiada następny, zwykle jedną postać. Wzmianka `@Alice` w twojej wiadomości unieważnia ten wybór. W trybie Conversation bierze pod uwagę rozmowę, status z harmonogramu i rozmowność. |
| **Manual** | Nikt nie odpowiada sam z siebie. W trybie Roleplay użyj selektora **Trigger Response** (wywołanie odpowiedzi). W trybie Conversation wywołaj jedną lub więcej postaci wzmianką `@mention` albo użyj selektora. |

Przy kolejności **Smart** model może ustawić w kolejce kilka postaci. Od razu odpowiada tylko pierwsza. Aby wygenerować odpowiedź następnej postaci z kolejki, użyj selektora **Trigger Response** albo wyślij pustą wiadomość.

Jeśli masz wybrany [Decision model](../connections/decision-models.md) (model decyzyjny), możesz włączyć pod nim **Also use it to pick who speaks when Response Order is Smart** (wybieraj nim także mówiącego w kolejności Smart). Kolejność Smart prosi wtedy o wynik tak/nie dla każdego kandydata.

- Pytania współdzielą pięć ostatnich wiadomości i listę kandydatów z imieniem, statusem, aktywnością, rozmownością i krótkim fragmentem osobowości każdego z nich. Zdalna usługa też otrzymuje tę listę. Zobacz [Co widzi model](../connections/decision-models.md#what-the-model-sees).
- Szybkość i koszt zależą od modelu i liczby kandydatów.
- W trybie Roleplay Marinara wybiera najbardziej prawdopodobnego mówiącego. W trybie Conversation odpowiada każdy, kto ma powód, zaczynając od najbardziej prawdopodobnego. Postać, która właśnie mówiła, czeka, jeśli ktoś inny ma powód odpowiedzieć.
- Jeśli model decyzyjny nie odpowie, kolejność Smart wykonuje swoje zwykłe wywołanie modelu.

W trybie Roleplay przy **Individual** z kolejnością **Smart** lub **Manual** pierwszą opcją selektora jest **Smart**, oznaczona ikoną osób. Prosi model o wybranie następnego mówiącego dla tej jednej odpowiedzi. Zapisana kolejność się nie zmienia.

### Ręczne wywołanie odpowiedzi

Użyj selektora **Trigger Response**, aby wybrać mówiącego. Na komputerze i na telefonie to przycisk obok **Send** (wyślij), z etykietą **Trigger character response**. Aby wskazać mówiącego w wiadomości, wpisz `@` i imię postaci. Pojawi się lista autouzupełniania.

<a id="more-individual-settings"></a>
### Więcej ustawień trybu Individual

- **Add Turn To Prompt** (dodanie tury do promptu) jest domyślnie włączone. Dodaje krótką instrukcję z imieniem postaci, która ma odpowiedzieć.
- **Name Prefix History** (prefiksy imion w historii, tylko Roleplay) jest domyślnie wyłączone. Zmienia sposób oznaczania wcześniejszych wiadomości imionami mówiących. Zostaw je wyłączone, chyba że któraś postać ciągle myli, kto co powiedział.
- **Others' Public Faces** (publiczny wizerunek innych postaci). Ta opcja (tylko Roleplay) jest domyślnie wyłączona. Każda postać dostaje tylko własną kartę, więc zna pozostałe jedynie z tego, co dzieje się w czacie. Włącz opcję, aby w turze każdej postaci dodać tekst **Public Face** pozostałych aktywnych postaci. Zawiera on tylko to, co każdy w scenie może o nich wiedzieć, bez sekretów. Pomija się postacie nieaktywne i te z pustym polem Public Face. Marinara dodaje te teksty tuż po pierwszej wiadomości systemowej. Jeśli preset ma znacznik **Others' Public Faces**, teksty są dodawane w miejscu znacznika. Jak je wypełnić, opisuje [Osobowość i historia](../characters/creating-and-editing-characters.md#personality--story). Znacznik opisuje [Edytor presetów i menedżer promptów](../prompts/presets.md).

W grupie Roleplay w trybie Individual tura każdej postaci wysyła tylko jej własną kartę postaci, razem z polami Example Dialogue, Depth Prompt i Post-History Instructions. Wpisy lorebooka dotyczące tej postaci, Author's Note (notatka autora) i sekcje presetu zostają w całości, nawet gdy opisują inną postać, więc umieszczaj w nich to, co powinna wiedzieć każda postać. Aby dać postaciom kartę innego członka grupy, wstaw makro z ID jego karty do sekcji presetu. Wymaga to czatu z presetem promptu. Zobacz [Odwołanie do innej karty przez jej ID](../prompts/macros.md#reference-another-card-by-its-id).

W grupie Conversation w trybie Individual każda tura pomija też tekst oznaczony jako należący do innej postaci, na przykład wpis lorebooka ujęty w tagi `<Bob>`, oraz kopie tekstu z karty innej postaci.

### **Chat scenario override** (Roleplay)

**Chat scenario override** (własny scenariusz czatu) daje całej grupie jeden wspólny scenariusz. Tekst w polu zastępuje w prompcie własny scenariusz każdej postaci. Puste pole zostawia scenariusze bez zmian. Nie ma przełącznika. Aby edytować w większym oknie, kliknij ikonę rozwijania (podpowiedź **Expand editor**, okno z tytułem **Chat scenario override**). Ten tekst dotyczy tylko tego czatu i nie zapisuje się w profilach ustawień.

Czat Roleplay z jedną postacią ma to samo pole w **Chat Settings → Chat scenario override**. Przydaje się, gdy chcesz umieścić tę samą postać w innej sytuacji bez zmieniania karty.

### **Character Exchanges** (Conversation)

W czacie grupowym Conversation opcja **Character Exchanges** (rozmowy między postaciami) w **Chat Settings → Autonomous Messaging** (ustawienia czatu → wiadomości autonomiczne) pozwala postaciom rozmawiać ze sobą, nie tylko z tobą. Domyślnie jest wyłączona. Zobacz [Rozmowy między postaciami w grupie](../conversation/schedules.md#let-group-characters-talk-to-each-other).

## Ustawienia i wartości domyślne

| Ustawienie | Gdzie | Domyślnie |
| --- | --- | --- |
| **Mode** | sekcja Group Chat | **Merged (Narrator)** w trybie Roleplay, **Grouped** w trybie Conversation |
| **Color Dialogues** | Roleplay, Merged | wyłączone |
| **Automate active characters** | Roleplay, Merged | Off |
| **Response Order** | Individual | Sequential |
| **Add Turn To Prompt** | Individual | włączone |
| **Name Prefix History** | Roleplay, Individual | wyłączone |
| **Others' Public Faces** | Roleplay, Individual | Wyłączone |
| **Chat scenario override** | Roleplay | puste |
| **Character Exchanges** | Conversation, Autonomous Messaging | wyłączone |

Profile ustawień zapisują te ustawienia z wyjątkiem **Chat scenario override** i przypięć automatyzacji. Zobacz [Profile ustawień](settings-profiles.md).

## Szczegóły

<a id="automate-active-characters-merged-only"></a>
<a id="automate-active-characters-roleplay-merged-only"></a>

### **Automate active characters** (tylko przy **Merged**)

W trybie Merged karta każdej aktywnej postaci trafia do promptu przy każdej odpowiedzi. W trybie Roleplay **Automate active characters** (automatyzowanie aktywnych postaci) może włączać i wyłączać karty za ciebie, żeby duża obsada nie zapełniała kontekstu. Ma trzy opcje i domyślnie jest ustawione na **Off**.

| Opcja | Co robi |
| --- | --- |
| **Off** | Aktywne postacie wybierasz przełącznikami z okiem. |
| **Decision model** | Przed każdą odpowiedzią twój [Decision model](../connections/decision-models.md) odpowiada na jedno pytanie tak/nie o każdą postać: czy ta postać jest w scenie, którą kontynuuje odpowiedź, albo do niej wchodzi? Postać, o której tylko się mówi albo którą ktoś wspomina, pozostaje wyłączona. |
| **Character Tracker** | O tym, kto jest aktywny, decydują obecne postacie z ostatniej odpowiedzi według agenta [Character Tracker](../agents/built-in-agents.md#character-tracker). Nie wymaga to dodatkowego wywołania modelu, ale działa z jedną turą opóźnienia: postać, która teraz wchodzi do sceny, zostaje włączona dopiero przy następnej odpowiedzi. |

Wskazówka pod ustawieniem informuje, kiedy czegoś brakuje: nie wybrano modelu decyzyjnego, Character Tracker jest wyłączony w tym czacie albo tracker działa ręcznie i zmienia listę dopiero po uruchomieniu.

- **Przypięcia.** Gdy automatyzacja jest włączona, każdy wiersz postaci pokazuje pinezkę na lewo od oka. Kliknij ją, aby przypiąć postać w obecnym stanie, włączoną lub wyłączoną; automatyzacja nie zmienia wtedy jej stanu. Ręczne przełączenie oka też przypina postać. Kliknij pinezkę ponownie, aby odpiąć postać. Przełączenie automatyzacji na **Off** usuwa wszystkie przypięcia.
- **Narrator pozostaje aktywny.** Wyznaczony Narrator nigdy nie jest wyłączany.
- **Przy braku odpowiedzi lista pozostaje bez zmian.** W trybie **Decision model**, jeśli model nie odpowie, używana jest ostatnia scena z Character Tracker, o ile istnieje. Dotyczy to też modelu, który najpierw myśli, chyba że włączone jest **Also gate agents that run before the reply** (sprawdzaj także agentów działających przed odpowiedzią), oraz obsady zbyt dużej dla danych wejściowych modelu decyzyjnego. Jeśli żadne z nich nie da odpowiedzi, lista zostaje taka, jaka jest.
- **Co najmniej jedna postać pozostaje aktywna.** Wynik, który wyłączyłby wszystkich, nie zostaje zastosowany.
- **Agent Character Activity ma pierwszeństwo.** Jeśli czat ma własnego agenta z typem wyniku **Character Activity**, to ten agent ustala, kto jest aktywny.

Character Tracker zapisuje własną nazwę każdej postaci. Marinara dopasowuje ją do karty najpierw po identyfikatorze karty, potem po imieniu, a potem po wpisach **Other names** (inne nazwy) w sekcji **Basics** (podstawowe informacje) karty. Jeśli tracker nie wymieni żadnej postaci z czatu, bieżąca lista pozostaje bez zmian. Automatyzacja działa przed każdą odpowiedzią, swipe'em i ponownym generowaniem, a pomija **Continue** i funkcję Impersonate. Ustawienie zapisuje się w profilach ustawień. Przypięcia dotyczą tylko bieżącego czatu.

## Powiązane przewodniki

- [Tryb Conversation: pierwsze kroki](../conversation/getting-started.md): wiadomości autonomiczne i harmonogramy.
- [Organizacja biblioteki postaci](../characters/library-organization.md): tworzenie folderów, z których dodajesz postacie.
- [Przegląd ustawień czatu](chat-settings.md): sekcje **Characters** i **Group Chat**.
- [Modele decyzyjne](../connections/decision-models.md): model używany przez **Automate active characters**.
