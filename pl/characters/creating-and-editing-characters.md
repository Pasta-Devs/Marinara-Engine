# Tworzenie i edycja postaci

Karta postaci to plik, który definiuje postać AI: kim jest, jak mówi, jak wygląda i od czego zaczyna się czat z nią. Pisze się ją w edytorze **Character editor** (edytor postaci). AI czyta pola karty przy każdej odpowiedzi, więc im jaśniej i konkretniej piszesz, tym spójniejsza jest postać.

## Tworzenie postaci

1. Kliknij **Characters** (postacie) na górnym pasku nawigacji. Jeśli tej pozycji nie widzisz, najpierw otwórz **More** (więcej).
2. Kliknij **Add** (dodaj). Otwiera się okno **Create character** (Utwórz postać).
3. Wpisz nazwę w polu **Name \***. Nazwa jest wymagana.
4. Kliknij okrągłe pole awatara, żeby dodać obrazek. Ten krok jest opcjonalny.
5. Kliknij **Create character**.

Karta zapisuje się z pustymi polami i otwiera się edytor **Character editor**.

6. Otwórz sekcję **Personality & story** (osobowość i historia) i napisz **Description** (Opis): kim jest postać. Potem otwórz **Greetings & dialogue** (powitania i dialog) i dodaj **First message** (Pierwsza wiadomość), od której zaczyna się czat w trybie Roleplay.
7. Kliknij **Save** (zapis) w nagłówku.

Jeśli masz już plik karty, kliknij zamiast tego **Import / Export** (import i eksport). Zobacz [Importowanie i eksportowanie kart postaci](import-export.md).

### Rozpoczynanie czatu z postacią

Wybierz postać przy rozpoczynaniu czatu. Zobacz [Tryb Roleplay: pierwsze kroki](../roleplay/getting-started.md) albo [Tryb Conversation: pierwsze kroki](../conversation/getting-started.md).

<a id="the-character-editor-at-a-glance"></a>

## Edytor postaci w skrócie

Edytor postaci zastępuje obszar czatu pełnoekranowym obszarem pracy. Panel boczny wymienia jego sekcje w pięciu grupach. Wszystkie sekcje są na jednej przewijanej stronie, a kliknięcie sekcji na liście przenosi do niej. Przy każdej sekcji na liście widać krótki status, na przykład **Needs a name** lub **3 of 4**. Wpisz tekst w polu **Find a setting** (wyszukiwanie ustawienia) u góry listy, żeby znaleźć sekcję zawierającą dane pole. Na wąskim ekranie lista zwija się do wysuwanego panelu, który otworzysz nazwą sekcji nad formularzem.

| Grupa | Sekcje |
| --- | --- |
| **Who they are** (kim są) | **Basics** (podstawy), **Personality & story** |
| **How they look** (jak wyglądają) | **Appearance** (Wygląd), **Colors** (Kolory), **Images** (Obrazy) |
| **How they talk** (jak mówią) | **Greetings & dialogue**, **Player setup** (konfiguracja gracza), **Conversation**, **Voice** (Głos) |
| **Their world** (ich świat) | **Lorebook**, **Game stats** (statystyki gry) |
| **Behind the scenes** (Za kulisami) | **Prompts & scripts** (prompty i skrypty), **Card details** (szczegóły karty) |

W nagłówku są najczęściej używane kontrolki:

- Strzałka **Back** (wstecz), kafelek awatara, pole nazwy oraz pole tytułu lub komentarza na krótką etykietę w rodzaju `Modern AU version`. Wiersz pod nimi pokazuje autora i wersję.
- **Save**. Przycisk jest nieaktywny, dopóki czegoś nie zmienisz. W trakcie pracy pokazuje napis **Uploading…** (wgrywa się awatar), **Embedding…** (lorebook jest dołączany do karty) albo **Saving…**.
- Gwiazdka **Favorite** (ulubiona).
- Menu **…** (**More actions**, więcej działań) zawiera:
  - **Ask Professor Mari** (zapytaj Professor Mari) otwiera rozmowę o tej karcie.
  - **Export character** (eksport postaci). Zobacz [Importowanie i eksportowanie kart postaci](import-export.md).
  - **Update from card file…** (aktualizacja z pliku karty), a w przypadku karty z Card browser także **Check for update** (sprawdzenie aktualizacji). Zobacz [Aktualizowanie posiadanej postaci](import-export.md#update-a-character-you-already-have).
  - **Przenieś do person** przenosi tę kartę do twoich person. Zobacz [Przenoszenie karty między Characters a Personas](personas.md#move-a-card-between-characters-and-personas).
  - **Import character as persona** (import postaci jako persony), czyli skopiowanie tej karty do nowej persony. Zobacz [Persony](personas.md).
  - **Duplicate character** (duplikowanie postaci).
  - **Delete character** (usunięcie postaci).

Opuszczenie edytora najpierw zapisuje zmiany. Jeśli zapis się nie powiedzie, edytor pozostaje otwarty z twoją wersją roboczą, żeby można było spróbować ponownie.

Sekcje, które mają własne przewodniki:

| Sekcja | Przewodnik |
| --- | --- |
| **Appearance** (część **Wardrobe**, garderoba) | [Garderoba: stroje i przemiany](wardrobe.md) |
| **Colors** i **Game stats** | [Kolory postaci i Statystyki Roleplay](colors-and-stats.md) |
| **Images** | [Sprite'y postaci](sprites.md) i [Galerie postaci i person](galleries.md). Zobacz [Obrazy](#images) poniżej. |
| **Player setup** | [Player setup](interactive-onboarding.md) |
| **Conversation** | [Profile w trybie Conversation mode](../conversation/profiles.md) |
| **Lorebook** | [Podpinanie lorebooków do postaci](../lorebooks/linking-to-characters.md) |

Poniższe części omawiają pozostałe sekcje, a do tego awatary i historię wersji.

<a id="metadata-tab"></a>

<a id="basics"></a>

## Podstawy

Sekcja **Basics** zawiera awatar i dane służące do nazywania i sortowania karty. Większość z nich nie trafia do AI.

- Awatar z narzędziem kadrowania. Zobacz [Dodawanie awatara](#add-an-avatar).
- **Name**. Wyświetlana nazwa. W promptach to `{{char}}`, symbol zastępczy, który Marinara zamienia na nazwę postaci.
- **Creator**. Osoba, która stworzyła kartę, podawana jako autor przy udostępnianiu.
- **Title / comment** (tytuł / komentarz). Krótka etykieta, na przykład `Modern AU version`, widoczna pod nazwą.
- **Other names** (inne nazwy). Przezwiska, pełne imiona i nazwiska lub tytuły, których używa postać, np. `Clark Kent, Kal-El, Mr. Kent`. Wpisz je po przecinku i naciśnij <kbd>Enter</kbd> albo kliknij **Add**. W czatach Roleplay mogą przybierać kolor imienia. Character Tracker powiąże też z kartą postać śledzoną pod jedną z tych nazw. Zobacz [Kolory postaci](colors-and-stats.md#the-three-colors).
- **Tags**. Wpisz tagi w polu dodawania tagu i naciśnij <kbd>Enter</kbd> albo kliknij **Add**. Kilka tagów rozdziel przecinkami. Pole proponuje tagi używane już w bibliotece, od najczęściej używanych. Pojedynczy tag usuwa jego X, a wszystkie naraz przycisk **Remove all** (usunięcie wszystkich).
- **Talkativeness**. Suwak od 0 do 100 procent. Decyduje o tym, jak często ta postać odzywa się na czatach grupowych. Domyślnie 50 procent.

<a id="card-tab"></a>

<a id="personality--story"></a>

## Osobowość i historia

Sekcja **Personality & story** zawiera pola określające, jak model postrzega i odgrywa postać. Każde pole pokazuje swój szacowany rozmiar w tokenach (małych kawałkach tekstu, które czyta model).

| Pole | Co wpisać | Trafia do AI |
| --- | --- | --- |
| **Description** | Ogólna tożsamość i rola postaci. | W każdym prompcie |
| **Personality** | Temperament, sposób mówienia, typowe zachowania. | Tak |
| **Backstory** | Historia, pochodzenie, ważne relacje. | Tak |
| **Scenario** | Domyślna sytuacja wyjściowa nowych czatów z tą postacią. | Tak |
| **Public face** (publiczny wizerunek) | Karta bez prywatnych informacji. | Tylko na żądanie makra lub ustawienia |

**Public face** to wszystko, co inne postacie mogą zobaczyć lub wiedzieć o tej postaci: wygląd, sposób bycia, rola, reputacja i jawne relacje. Pomiń sekrety, myśli, prywatną przeszłość i instrukcje odgrywania postaci. To pole nigdy nie jest wysyłane w ramach jej karty. Prompt odczytuje je tylko tam, gdzie umieścisz makro `{{publicFace}}`, a w przypadku persony `{{personaPublicFace}}`. Zobacz [Makra promptów](../prompts/macros.md#identity-character-and-persona-macros). W grupowym czacie Roleplay w trybie Individual opcja **Others' public faces** wysyła je w turach pozostałych postaci. Zobacz [Dodatkowe ustawienia trybu Individual](../chats/group-chats.md#more-individual-settings). Agent ze źródłem **Characters** lub **Persona** ustawionym na **Public face** czyta to pole zamiast karty. Zobacz [Inne ustawienia](../agents/custom-agents.md#other-settings). Przy włączonym **Send public faces** funkcja Impersonate w Roleplay czyta to pole zamiast karty. Zobacz [Ustawienia Impersonate](../chats/guided-and-impersonate.md#the-impersonate-settings). W przypadku persony opcja **Send public face** (wysyłanie publicznego wizerunku) w czacie Roleplay wysyła to pole zamiast reszty karty persony. Zobacz [Wysyłanie tylko publicznego wizerunku](choosing-your-persona.md#send-only-your-public-face).

<a id="appearance"></a>

## Wygląd

Sekcja **Wygląd** zawiera pole **Wygląd** (wygląd, ubranie, szczegóły wizualne) oraz [garderobę](#dress-a-character-with-the-wardrobe). Treść pola trafia do AI i służy też do wypełnienia promptu awatara AI.

Sekcja **Wygląd** ma dwie zakładki: **Proza** i **Tagi obrazów**. **Proza** to sam tekst opisu wyglądu. **Tagi obrazów** zawierają krótkie tagi do promptów obrazów, na przykład słowo wyzwalające LoRA (słowo kluczowe, które włącza własny styl obrazu). Wpisanie tagów zaznacza **Używaj do promptów obrazów**, a kropka na zakładce pokazuje, że są używane. Gdy to pole jest zaznaczone, a pole zawiera tagi, prompty obrazów używają ich dokładnie w zapisanej formie, a proza jest dołączana tylko jako dodatkowy kontekst. Odznacz je, żeby zachować tagi bez używania ich: prompty obrazów wracają wtedy do zakładki **Proza**. Tagi służą też do wypełnienia promptu awatara AI. Narrator zawsze widzi tekst z zakładki **Proza**. Sekcja **Obrazy** odsyła tutaj przyciskiem **Przejdź do wyglądu**. Zakładka **Tagi obrazów** ma własną różdżkę. Zobacz [Tagi obrazów z różdżki](#image-tags-from-the-wand).

Pod tagami pole **Negative tags** wymienia to, czym postać nigdy nie może być narysowana, na przykład `bangs` dla postaci, której długie włosy na obrazach wciąż dostają grzywkę. Pole dzieli z tagami ustawienie **Używaj do promptów obrazów**: wpisanie negatywnych tagów też je zaznacza. Gdy tagi powyżej są puste, prompty obrazów nadal używają zakładki **Proza**, a do niej dodają negatywne tagi. To, dokąd trafiają, zależy od obrazu:

- **NovelAI z promptami poszczególnych postaci**: do osobnego promptu negatywnego tej postaci, więc pozostałe postacie zachowują swoje grzywki.
- **Tylko ta postać na obrazie** (ilustracja, selfie, awatar, portret z trackera): do promptu negatywnego obrazu.
- **Kilka postaci na innym modelu obrazów**: pomijane we wspólnym prompcie negatywnym, który dotknąłby wszystkich. Agent Illustrator nadal usuwa te cechy z obrazu.

W agencie Illustrator zależą one od ustawienia **Attach card appearance**. Zobacz [Agent Illustrator](../media/illustrator-agent.md).

<a id="images-tab"></a>

<a id="images"></a>

## Obrazy

Sekcja **Images** zbiera ustawienia wyglądu postaci na obrazach. Przyciski u góry prowadzą do poszczególnych części:

- **Character sheet** (arkusz postaci) to obraz referencyjny postaci. Kliknij **Manage** (zarządzanie), aby utworzyć, wgrać lub wybrać arkusz. Włącz pod nim **Use as reference for illustrations** (użycie jako referencji do ilustracji), żeby w ilustracjach, selfie i klipach był wysyłany zamiast awatara. Zobacz [Arkusz postaci](sprites.md#character-sheet).
- **Selfie instructions** (instrukcje do selfie) to opcjonalne wskazówki dla selfie postaci w trybie Conversation, np. styl zdjęcia lub wyraz twarzy. Noodle i Slurp też mogą z nich korzystać po włączeniu tej opcji w ich ustawieniach. Zobacz [Selfie](../conversation/selfies.md).
- **Sprites** (sprite'y) zawiera wyrazy twarzy, sprite'y całej sylwetki i klipy do połączeń. Zobacz [Sprite'y postaci](sprites.md).
- **Gallery** (galeria) przechowuje obrazy i filmy powiązane z postacią. Zobacz [Galerie postaci i person](galleries.md).

Sekcja **Images** persony zawiera te same części oprócz **Selfie instructions**.

## Powitania i dialog

Sekcja **Greetings & dialogue** ustala, jak zaczyna się czat i jak brzmi postać:

- **First message**. Wiadomość otwierająca nowy czat w trybie Roleplay. Czaty w trybach Conversation i Game nie zaczynają się od powitania.
- **Alternate greetings** (alternatywne powitania). Dodatkowe wiadomości otwierające. Przy rozpoczynaniu czatu w trybie Roleplay można wybrać, której użyć. Kontrolki w górę i w dół zmieniają ich kolejność, a X usuwa wybrane powitanie.
- **Example dialogue**. Przykładowe wymiany zdań, które uczą głosu postaci. Wymiany rozdzielaj znacznikiem `<START>`, a jako symboli zastępczych używaj `{{user}}` i `{{char}}`.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

Powitania i przykładowe wiadomości mogą pokazywać obrazy z galerii postaci. Zobacz [Ponowne używanie obrazu z galerii w wiadomościach i powitaniach](galleries.md#reuse-a-gallery-image-in-messages-and-greetings). Gdy powitania pokazują obrazy z innych stron internetowych, przycisk **Save images locally** (zapisanie obrazów lokalnie) zachowuje ich kopię w galerii. Zobacz [Zapisywanie obrazów z sieci w powitaniach](galleries.md#save-web-images-from-greetings).

<a id="write-a-card-field-with-the-wand"></a>

## Generowanie pola karty różdżką

Nad polami **Summary**, **Description**, **Personality**, **Backstory**, **Appearance** (obie zakładki), **Scenario**, **Public face**, **Example dialogue**, **First message** i każdym **Alternate greeting** znajduje się przycisk z samą ikoną różdżki. Jego podpowiedź podaje nazwę pola, które wypełnia.

Zanim zaczniesz: skonfiguruj działające połączenie tekstowe. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

1. Wpisz w polu pomysły, które chcesz zachować, na przykład `smart, scientist, handsome`, albo zostaw je puste.
2. Uzupełnij inne pola karty, które AI ma wykorzystać jako punkt odniesienia. Nie musisz najpierw zapisywać.
3. Kliknij różdżkę danego pola. Marinara pisze to pole, traktując twój tekst jako punkt wyjścia. Długość zależy od tego, ile mówią twój tekst i karta. Jeśli pole ma ustalony format, na przykład wypunktowanie albo wiersze z etykietami, lub jego tekst o taki format prosi, różdżka się go trzyma.
4. Popraw wynik, a potem kliknij **Save**. Aby przywrócić wcześniejszy tekst, kliknij **Undo** (cofnięcie) w komunikacie, który pojawia się, gdy różdżka skończy.

Niektóre różdżki piszą coś innego:

| Pole | Co pisze różdżka |
| --- | --- |
| **Summary** (podsumowanie) | Jedno lub dwa zdania na podstawie nazwy karty oraz pól **Description**, **Personality**, **Backstory** i **Scenario**. Zastępują tekst w polu. |
| **Example dialogue** | Dwie lub trzy krótkie przykładowe wymiany zdań. |
| **First message** i **Alternate greeting** | Jedną wiadomość otwierającą, od jednego do trzech akapitów, która zostawia ci miejsce na odpowiedź. W pustym polu **Alternate greeting** wiadomość zaczyna się od innej sytuacji niż pozostałe powitania. |
| **Public face** | Resztę karty bez prywatnych informacji. |
| **Image tags** (Tagi obrazów) w polu **Appearance** (Wygląd) | Jeden wiersz tagów obrazów. Zobacz [Tagi obrazów z różdżki](#image-tags-from-the-wand). |

Różdżka używa modelu, który ma zadanie **Agents** (agenci) w panelu **Connections** (połączenia), a jeśli takiego nie ma, modelu **Main** (główny). Gdy ten model zawiedzie, zastępuje go model ustawiony w **If it fails** (jeśli zawiedzie).

Różdżka zastępuje tylko wybrane pole w niezapisanej wersji roboczej. Jeśli generowanie się nie powiedzie, twój tekst zostaje. Jeśli podczas oczekiwania edytujesz to pole albo przełączysz się na inną kartę, spóźniony wynik nie nadpisze twojej pracy. **Undo** też nie rusza pola, które zmienisz po użyciu różdżki. Do używania różdżki nie potrzebujesz asystentki Professor Mari.

<a id="image-tags-from-the-wand"></a>

### Tagi obrazów z różdżki

Różdżka na zakładce **Tagi obrazów** pola **Wygląd** tworzy tagi z opisu wyglądu na karcie, głównie z samego pola **Wygląd**. Zaznacza **Używaj do promptów obrazów**.

- Tagi już wpisane w polu, których opis wyglądu nie wyjaśnia, na przykład słowo wyzwalające LoRA, pozostają dokładnie w zapisanej formie na początku wiersza.
- Za nimi pojawiają się nowe tagi: `1girl`, `1boy` lub `1other`, a potem trwałe cechy: budowa ciała, włosy, oczy, skóra, twarz i znaki szczególne. Gdy nie zachowano żadnych tagów, wiersz zaczyna się od `1girl`, `1boy` lub `1other`.
- Nowe tagi są po angielsku, małymi literami, w stylu znanym modelom obrazów z Danbooru (serwisu z obrazami anime, na którego tagach uczyło się wiele modeli), oddzielone przecinkami.
- Nowe tagi opisują tylko cechy podane w karcie. Pomijają ubrania, wyrazy twarzy, pozy i miejsca, bo te zmieniają się między scenami.

Tagi pochodzą z modelu, a nie z listy rzeczywistych tagów Danbooru, więc mogą być sformułowane w sposób nieznany twojemu modelowi obrazów. Sprawdź wiersz i popraw go przed zapisaniem.

<a id="add-an-avatar"></a>

## Dodawanie awatara

Awatar to obrazek pokazywany przy postaci na czacie i w bibliotece.

### Wgranie obrazka

1. Kliknij kafelek awatara w nagłówku edytora.
2. Wybierz plik obrazu. Nowy obrazek pojawia się od razu.

Awatar możesz też wgrać, wygenerować, edytować lub usunąć w sekcji **Basics**. Żeby go wykadrować, kliknij tam obrazek, przeciągnij kwadrat lub jego rogi, a potem kliknij **Done** (gotowe).

### Generowanie awatara przez AI

Zanim zaczniesz: dodaj połączenie do generowania obrazów. Przycisk awatara AI pojawia się dopiero wtedy, gdy takie połączenie istnieje. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

1. Najedź na kafelek awatara i kliknij przycisk różdżki. Otwiera się okno **Generate character avatar** (generowanie awatara postaci).
2. Wybierz połączenie w polu **Image generation connection** (połączenie do generowania obrazów).
3. Przejrzyj lub popraw pole **Prompt awatara**. Prompt zaczyna się od tagów z zakładki **Tagi obrazów** w sekcji **Wygląd**, gdy zaznaczono **Używaj do promptów obrazów** i wpisano tagi. W przeciwnym razie korzysta z pola **Wygląd**, potem **Opis**, a potem **Osobowość**, zależnie od tego, które pierwsze zawiera tekst.
4. Jeśli karta ma już awatar, można zaznaczyć pole wyboru **Use current avatar as a reference** (użycie bieżącego awatara jako referencji). Jeśli karta ma [arkusz postaci](sprites.md#character-sheet), można zaznaczyć **Use the character sheet as a reference** (użycie arkusza postaci jako referencji) i zostawić prompt pusty.
5. Kliknij **Generate** (generuj). Żeby spróbować ponownie, kliknij **Regenerate**.
6. Kiedy wynik ci się podoba, kliknij **Use avatar** (użycie awatara).

Rozmiar obrazka pochodzi z rozmiaru obrazów **Portraits** (portrety) w ustawieniach generowania obrazów. Domyślnie wynosi 1024 na 1024. Jeśli opcja **Review image and video prompts** (przegląd promptów obrazów i wideo) jest włączona, przed każdym żądaniem pojawia się krok przeglądu promptu.

<a id="voice-tab"></a>

## Głos

Sekcja **Voice** ustala, jak brzmi postać, kiedy funkcja Text to speech (synteza mowy) czyta jej wypowiedzi na głos.

- **Voice**. Głos tej postaci. Zmiana zapisuje się od razu, bez klikania **Save**. To samo ustawienie co wiersz tej postaci w ustawieniach zadania **Voice** w panelu **Connections**. Puste pole oznacza głos domyślny. Jeśli inna karta o pasującej nazwie ma głos (na przykład ta karta jest jej kopią z alternatywnego uniwersum, czyli AU), puste pole pokazuje nazwę tego głosu, bo ta karta również z niego korzysta.
- **Preview** (Odsłuchaj). Odtwarza krótką kwestię tym głosem. Pada w niej nazwa postaci albo, jeśli jest ustawiona, nazwa z pola **Phonetic name** (nazwa fonetyczna).
- **Phonetic name**. Opcjonalny zapis, który służy wyłącznie do poprawienia wymowy. Należy do karty, więc kliknij **Save**, żeby go zachować.

Kiedy funkcja Text to speech jest wyłączona albo wszystkie postacie mają jeden wspólny głos, w miejscu pola **Voice** pojawia się krótka uwaga. Przy jednym wspólnym głosie uwaga proponuje przycisk **Use a voice per character** (osobny głos dla każdej postaci). Przycisk **Open Text to speech settings** (otwarcie ustawień syntezy mowy) otwiera ustawienia zadania **Voice** w panelu **Connections**. Zobacz [Konfiguracja syntezy mowy (TTS)](../media/tts-setup.md).

<a id="advanced-tab"></a>

## Prompty i skrypty

Sekcja **Prompts & scripts** zbiera ustawienia promptu. Przy zwykłej postaci zostaw je puste. Działają w trybach Conversation, Roleplay i Game. Preset trybu Conversation albo Game zmienia otaczający prompt, ale nie wyłącza pól Post-history instructions ani Depth prompt danej postaci.

- **System prompt**. Instrukcje dla konkretnej postaci, dodawane przez blok postaci w aktywnym presecie, kontekst postaci w trybie Conversation albo kartę postaci w trybie Game. Nie zastępuje głównego promptu systemowego czatu.
- **Post-history instructions**. Tekst umieszczany po historii czatu, tuż przed tym, jak AI zacznie pisać, na przykład "Stay in character".
- **Depth prompt**. Tekst wstawiany do historii czatu. **Depth** (głębokość) to liczba wiadomości wstecz: 0 oznacza miejsce tuż za ostatnią wiadomością. Domyślnie 4. **Role** (rola) to **System**, **User** albo **Assistant**. Domyślnie System.

Sekcja **Regex scripts** zbiera skrypty typu znajdź i zamień, działające tylko dla tej jednej postaci. Zobacz [Skrypty regex](../extending/regex-scripts.md).

<a id="use-an-alternative-field-in-selected-chats"></a>

## Alternatywne pola w wybranych czatach

Alternatywne pole nadaje tej samej postaci inny opis, wygląd, historię lub inny szczegół w wybranych czatach, a wszystkie pozostałe czaty zachowują oryginał. Przycisk **Add alternative field** (dodaj alternatywne pole) jest pod polami **Description**, **Personality**, **Backstory**, **Scenario**, **Public face**, **Appearance** (Wygląd) i **Example dialogue**.

1. Kliknij **Add alternative field** pod polem, które chcesz zmienić. Marinara kopiuje tekst pola do nowego wariantu.
2. Opcjonalnie: kliknij jego tytuł, na przykład **Backstory alternative 1** (Historia postaci – alternatywa 1), i wpisz nazwę, na przykład `Young`. Nazwa może mieć najwyżej 60 znaków. Zostaw nazwę pustą, żeby zachować numerowany tytuł.
3. Edytuj wariant. Ma własną różdżkę, która traktuje tekst i nazwę wariantu jako punkt wyjścia i nie zmienia oryginalnego pola. Gdy wariant nie ma ani tekstu, ani nazwy, różdżka pisze wersję inną niż oryginał i pozostałe warianty.
4. Otwórz **Active in 0 chats** (aktywne w 0 czatach) i zaznacz czaty, które mają go używać. Lista zawiera tylko czaty z tą postacią.
5. Kliknij **Save**.

Wariant można też wybrać z poziomu czatu. Otwórz **Chat settings** (ustawienia czatu) i rozwiń **Card field alternatives** (alternatywne pola karty). Sekcja wymienia personę czatu i każdą postać w czacie, która ma warianty, z osobnym menu dla każdego pola. Wybierz **Original** (oryginał) albo wariant po nazwie. Karta zapisuje się od razu, a wybór obowiązuje od następnej odpowiedzi. Sekcja jest ukryta, gdy nic w czacie nie ma wariantów.

Zasady:

- Czat może używać tylko jednego wariantu danego pola. Zaznaczenie czatu w innym wariancie albo wybranie innego wariantu w Chat settings przenosi go tam.
- Bez zaznaczonych czatów wariant pozostaje nieaktywny na później.
- Pusty wariant czyści to pole w swoich czatach.
- Wariant pola **Wygląd** ma własne zakładki **Proza** i **Tagi obrazów** oraz własne **Negative tags**. W jego czatach jego tagi i negatywne tagi zastępują te z karty. Gdy tagi wariantu są puste lub odznaczone, prompty obrazów używają prozy wariantu, nigdy tagów karty. Nowy wariant kopiuje też tagi karty. Jego zakładka **Tagi obrazów** ma własną różdżkę, która odczytuje prozę i tagi wariantu.
- Nadpisania scenariusza i wyglądu do obrazów ustawione dla konkretnego czatu nadal mają pierwszeństwo.
- Pole **Summary** nie ma wariantów. Te z wcześniejszych wersji aplikacji zostają w karcie i jej eksportach, ale nic ich nie używa.
- Jeśli postać opuści czat, jej przypisanie zostaje wstrzymane i wznawia się po ponownym dodaniu postaci.
- Eksport, import i duplikowanie karty oraz konwersja między postaciami a personami zachowują tekst wariantów, ale czyszczą zaznaczenia czatów. Kopie zapasowe całego profilu zachowują zaznaczenia.

Aby usunąć wariant, kliknij jego przycisk kosza, potwierdź **Delete** (usunięcie), a potem kliknij **Save**. Jego czaty wracają do oryginalnego pola. Usunięcie wariantu nigdy nie usuwa oryginalnego pola.

<a id="dress-a-character-with-the-wardrobe"></a>

## Ubieranie postaci przy użyciu garderoby

Sekcja **Wardrobe** znajduje się pod polem **Appearance**, w sekcji **Appearance**. Przechowuje stroje, które uzupełniają pole Appearance, i przemiany, które je zastępują, dzięki czemu czat może zmieniać wygląd postaci bez kopiowania całej karty. Wybierz, co postać nosi, w **Chat settings → Wardrobe** (Ustawienia czatu → Garderoba). Zobacz [Garderoba: stroje i przemiany](wardrobe.md).

## Szczegóły karty

Sekcja **Card details** zawiera informacje potrzebne do śledzenia i udostępniania karty. W czatach żadna z nich nie trafia do AI.

- **Character ID**. Wartość tylko do odczytu. Pojawia się po zapisaniu karty. Kliknij **Copy** (kopiowanie), żeby ją skopiować.
- **Version**. Numer wersji, który ustawiasz samodzielnie, na przykład `1.0`. Przełącznik **Automatic versioning** (automatyczne wersjonowanie) obok niego zachowuje wcześniejsze wersje i podnosi ten numer, gdy karta się zmienia. Zwykły zapis dodaje migawkę do historii wersji tylko wtedy, gdy ten przełącznik jest włączony.
- **Split description into fields** (podział opisu na pola). Przenosi oznaczone etykietami fragmenty tekstu (osobowość, wygląd, historię, scenariusz, zasady, przykładowy dialog) z pola **Description** do osobnych pól. Najpierw widać krótkie podsumowanie, a zastosowanie zmian zapisuje kartę jako nową wersję. Przycisk jest nieaktywny, dopóki pole **Description** jest puste.
- **Summary** (podsumowanie). Jedno lub dwa zdania o postaci, dla ciebie. Widać je na ekranie głównym, w podglądzie karty i w wynikach wyszukiwania. Różdżka tego pola pisze je na podstawie karty. Zobacz [Generowanie pola karty różdżką](#write-a-card-field-with-the-wand).
- **Creator notes**. Notatki o karcie, na przykład wskazówki dotyczące użycia. Nigdy nie trafiają do AI.
- Panel **Version history** (historia wersji). Zobacz [Historia wersji](#version-history).

<a id="version-history"></a>

## Historia wersji

Gdy przełącznik **Automatic versioning** jest włączony, każdy zapis może dołożyć migawkę do panelu **Version history** w sekcji **Card details**. Do tego czasu panel pokazuje tekst `Previous card states will appear here after the next edit.` Licznik podaje liczbę zapisanych migawek. Aktualizacja postaci z nowszej karty zawsze najpierw zapisuje migawkę, nawet przy wyłączonym przełączniku. Zobacz [Aktualizowanie posiadanej postaci](import-export.md#update-a-character-you-already-have).

Porównanie zapisanej wersji z bieżącą kartą:

1. Otwórz sekcję **Card details**.
2. W panelu **Version history** kliknij zapisaną wersję. Okno porównania zestawia pola karty obok siebie i oznacza każde, które się zmieniło.

Powrót do starszej wersji:

1. Otwórz okno porównania dla tej wersji albo kliknij jej ikonę przywracania na liście.
2. Kliknij **Restore this version** (przywrócenie tej wersji) i potwierdź.

Marinara najpierw zapisuje bieżącą kartę w historii wersji (chyba że już odpowiada tej wersji), więc później da się do niej wrócić.

Inne kontrolki w panelu:

- Ikona ołówka zmienia numer wersji karty zapisany w migawce bez jej przywracania.
- Ikona kosza usuwa migawkę. Bieżąca karta się nie zmienia.
- **Reset** usuwa wszystkie zapisane migawki i ustawia wersję karty na 1.0. Marinara prosi o potwierdzenie, a tej operacji nie da się cofnąć. Przycisk **Reset** jest nieaktywny, dopóki masz niezapisane zmiany.

## Przeglądanie zmian w karcie proponowanych przez agenta

Na czacie w trybie Roleplay opcjonalny agent może zaproponować drobne poprawki w polach karty na podstawie sceny. Otwiera się wtedy okno **Review character card updates** (przegląd zmian w karcie postaci), w którym decydujesz, co zostaje. Przy każdej proponowanej zmianie:

- **Approve** (zatwierdzenie) wprowadza ją, podnosi numer wersji i dokłada wpis do historii wersji.
- **Regenerate** prosi agenta o kolejną próbę.
- **Reject** (odrzucenie) odrzuca ją.

Jeśli tekst zmienił się od czasu zgłoszenia propozycji, aplikacja ostrzega, zanim pozwoli wymusić edycję. Jak włączyć i wyłączyć takich agentów, opisuje [Agenci: pomocnicy AI w czatach](../agents/agents-overview.md).

## Jeśli to nie zadziałało

- **Różdżka nic nie robi albo zgłasza błąd.** Sprawdź, czy masz działające połączenie tekstowe. Przy błędzie wersja robocza nigdy nie zostaje nadpisana.
- **Brak przycisku awatara AI.** Najpierw dodaj połączenie do generowania obrazów.
- **Nie da się usunąć asystentki Professor Mari.** To wbudowana postać, którą Marinara resetuje przy każdym uruchomieniu. Zobacz [Professor Mari, twoja asystentka w aplikacji](../home/professor-mari.md).

## Powiązane przewodniki

- [Persony](personas.md)
- [Garderoba: stroje i przemiany](wardrobe.md)
- [Importowanie i eksportowanie kart postaci](import-export.md)
- [Porządkowanie biblioteki postaci](library-organization.md)
