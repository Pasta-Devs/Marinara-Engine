# Tworzenie i edycja postaci

Karta postaci to plik, który definiuje postać AI: kim jest, jak mówi, jak wygląda i od czego zaczyna się czat z nią. Pisze się ją w edytorze **Character Editor** (edytor postaci). AI czyta pola karty przy każdej odpowiedzi, więc im jaśniej i konkretniej piszesz, tym spójniejsza jest postać.

## Tworzenie postaci

1. Kliknij **Characters** (postacie) na górnym pasku nawigacji. Jeśli tej pozycji nie widzisz, najpierw otwórz **More** (więcej).
2. Kliknij **New** (nowa, ikona plusa). Otwiera się okno **Create Character** (tworzenie postaci).
3. Wpisz nazwę w polu **Name \***. Nazwa jest wymagana.
4. Kliknij okrągłe pole awatara, żeby dodać obrazek. Ten krok jest opcjonalny.
5. Kliknij **Create** (utwórz).

Karta zapisuje się z pustymi polami i otwiera się edytor **Character Editor**.

6. Otwórz zakładkę **Card** i napisz **Description** (opis): kim jest postać. W sekcji **Dialogue & Greetings** dodaj **First Message** (pierwsza wiadomość), od której zaczyna się czat w trybie Roleplay.
7. Kliknij **Save** (zapis) w nagłówku.

Jeśli masz już plik karty, kliknij zamiast tego **Import**. Zobacz [Importowanie i eksportowanie kart postaci](import-export.md).

### Rozpoczynanie czatu z postacią

Wybierz postać przy rozpoczynaniu czatu. Zobacz [Tryb Roleplay: pierwsze kroki](../roleplay/getting-started.md) albo [Tryb Conversation: pierwsze kroki](../conversation/getting-started.md).

## Edytor postaci w skrócie

Edytor **Character Editor** zastępuje obszar czatu pełnoekranowym miejscem pracy. Na szerokim ekranie zakładki tworzą rząd przycisków w nagłówku. Przy niektórych pośrednich szerokościach ekranu przyciski pokazują tylko ikony. Najedź kursorem na przycisk, aby zobaczyć jego nazwę. Na wąskim ekranie mieszczą się w menu pod nazwą. Zakładki po kolei to **Metadata**, **Card**, **Player Setup**, **Convo**, **Lorebook**, **Images** (obrazy), **Colors**, **Voice**, **Stats** i **Advanced**. Każda zakładka przeskakuje do swojej sekcji jednego długiego formularza, więc można też po prostu przewijać.

W nagłówku są elementy używane najczęściej:

- Strzałka **Back** (wstecz), kafelek awatara, pole nazwy oraz pole tytułu lub komentarza na krótką etykietę w rodzaju `Modern AU version`. Wiersz pod nimi pokazuje autora i wersję.
- **Save**. Przycisk jest nieaktywny, dopóki czegoś nie zmienisz. W trakcie pracy pokazuje napis **Uploading…** (wgrywa się awatar), **Embedding…** (lorebook jest dołączany do karty) albo **Saving…**.
- Gwiazdka **Favorite** (ulubiona).
- Menu **…** (**More actions**, więcej działań) zawiera:
  - **Ask Professor Mari** (zapytaj Professor Mari) otwiera rozmowę o tej karcie.
  - **Export character** (eksport postaci). Zobacz [Importowanie i eksportowanie kart postaci](import-export.md).
  - **Move to Personas** (przeniesienie do person) umieszcza tę samą kartę wśród twoich person. Zobacz [Przenoszenie karty między Characters a Personas](personas.md#move-a-card-between-characters-and-personas).

  - **Import character as persona** (import postaci jako persony), czyli skopiowanie tej karty do nowej persony. Zobacz [Persony](personas.md).
  - **Duplicate character** (duplikowanie postaci).
  - **Delete character** (usunięcie postaci).

Opuszczenie edytora najpierw zapisuje zmiany. Jeśli zapis się nie powiedzie, edytor pozostaje otwarty z twoją wersją roboczą, żeby można było spróbować ponownie.

Zakładki, które mają własne przewodniki:

| Zakładka | Przewodnik |
| --- | --- |
| **Player Setup** | [Player Setup](interactive-onboarding.md) |
| **Convo** | [Profile w trybie Conversation Mode](../conversation/profiles.md) |
| **Lorebook** | [Podpinanie lorebooków do postaci](../lorebooks/linking-to-characters.md) |
| **Images** | [Sprite'y postaci](sprites.md) i [Galerie postaci i person](galleries.md). Zobacz [Zakładka Images](#images-tab) poniżej. |
| **Colors** i **Stats** | [Kolory postaci i Statystyki Roleplay](colors-and-stats.md) |

Poniższe sekcje omawiają zakładki **Metadata**, **Card**, **Images**, **Voice** i **Advanced**, a do tego awatary i historię wersji.


<a id="images-tab"></a>

## Zakładka Images

Zakładka **Images** zbiera ustawienia wyglądu postaci na obrazach. Przyciski u góry prowadzą do poszczególnych sekcji.

- **Character Sheet** (arkusz postaci) to obraz referencyjny postaci. Kliknij **Manage** (zarządzanie), aby utworzyć, wgrać lub wybrać arkusz. Włącz **Use as reference image** (użycie jako obrazu referencyjnego), żeby podczas generowania obrazów arkusz miał pierwszeństwo przed awatarem. Zobacz [Arkusz postaci](sprites.md#character-sheet).
- **Selfie instructions** (instrukcje do selfie) to opcjonalne wskazówki dla selfie postaci w trybie Conversation, np. styl zdjęcia lub wyraz twarzy. Noodle i Slurp też mogą z nich korzystać po włączeniu tej opcji w ich ustawieniach. Zobacz [Selfie](../conversation/selfies.md).
- **Sprites** (sprite'y) zawiera wyrazy twarzy, sprite'y całej sylwetki i klipy do połączeń. Zobacz [Sprite'y postaci](sprites.md).
- **Gallery** (galeria) przechowuje obrazy i filmy powiązane z postacią. Zobacz [Galerie postaci i person](galleries.md).

Zakładka **Images** persony zawiera te same sekcje oprócz **Selfie instructions**.

<a id="metadata-tab"></a>

## Zakładka Metadata

Zakładka **Metadata** zbiera dane o tożsamości karty i jej porządkowaniu. Pomagają sortować, udostępniać i śledzić kartę. Większość z nich nie trafia do AI.

- **Character ID**. Wartość tylko do odczytu. Pojawia się po zapisaniu karty. Kliknij **Copy** (kopiowanie), żeby ją skopiować.
- **Name**. Wyświetlana nazwa. W promptach to `{{char}}`, symbol zastępczy, który Marinara zamienia na nazwę postaci.
- **Other names** (inne nazwy). Przezwiska, pełne imiona i nazwiska lub tytuły, których używa postać, np. `Clark Kent, Kal-El, Mr. Kent`. Wpisz je po przecinku i naciśnij <kbd>Enter</kbd> albo kliknij **Add** (dodaj). W czatach Roleplay mogą przybierać kolor imienia. Character Tracker powiąże też z kartą postać śledzoną pod jedną z tych nazw. Zobacz [Kolory postaci](colors-and-stats.md#the-three-colors).
- **Creator**. Osoba, która stworzyła kartę, podawana jako autor przy udostępnianiu.
- **Version**. Numer wersji, który ustawiasz samodzielnie, na przykład `1.0`. Przełącznik **Automatic versioning** (automatyczne wersjonowanie) obok niego zachowuje wcześniejsze wersje i podnosi ten numer, gdy karta się zmienia. Historia wersji zapisuje migawki tylko wtedy, gdy ten przełącznik jest włączony.
- **Talkativeness**. Suwak od 0 do 100 procent. Decyduje o tym, jak często ta postać odzywa się na czatach grupowych. Domyślnie 50 procent.
- **Tags**. Wpisz tagi w polu dodawania tagu i naciśnij <kbd>Enter</kbd> albo kliknij **Add** (dodaj). Kilka tagów rozdziel przecinkami. Pole proponuje tagi używane już w bibliotece, od najczęściej używanych. Pojedynczy tag usuwa jego X, a wszystkie naraz przycisk **Remove All** (usunięcie wszystkich).
- **Creator Notes**. Prywatne notatki, które nigdy nie trafiają do AI.

**Split description into fields** (podział opisu na pola) to przycisk pod polem **Version**. Przenosi oznaczone etykietami fragmenty tekstu (osobowość, wygląd, historię, scenariusz, zasady, przykładowy dialog) z pola **Description** do osobnych pól. Najpierw widać krótkie podsumowanie, a zastosowanie zmian zapisuje kartę jako nową wersję. Przycisk jest nieaktywny, dopóki pole **Description** jest puste.

Na tej zakładce jest też panel **Version history** (historia wersji). Zobacz [Historia wersji](#version-history).

<a id="card-tab"></a>

## Zakładka Card

Zakładka **Card** to główne miejsce pisania. Odnośniki u góry przeskakują do dowolnej sekcji, a każde pole ma licznik znaków aktualizowany na bieżąco.

| Pole | Co wpisać | Trafia do AI |
| --- | --- | --- |
| **Summary** (podsumowanie) | Krótki opis do biblioteki i podglądu karty. | Nie |
| **Description** | Ogólna tożsamość i rola postaci. | W każdym prompcie |
| **Personality** | Temperament, sposób mówienia, typowe zachowania. | Tak |
| **Backstory** | Historia, pochodzenie, ważne relacje. | Tak |
| **Appearance** | Wygląd, ubiór, szczegóły wizualne. Służy też jako zalążek promptu do awatara AI. | Tak |
| **Scenario** | Domyślna sytuacja wyjściowa nowych czatów z tą postacią. | Tak |
| **Public Face** (publiczny wizerunek) | Karta bez prywatnych informacji. | Tylko na żądanie makra lub ustawienia |

**Public Face** to wszystko, co inne postacie mogą zobaczyć lub wiedzieć o tej postaci: wygląd, sposób bycia, rola, reputacja i jawne relacje. Pomiń sekrety, myśli, prywatną przeszłość i instrukcje odgrywania postaci. To pole nigdy nie jest wysyłane w ramach jej karty. Prompt odczytuje je tylko tam, gdzie umieścisz makro `{{publicFace}}`, a w przypadku persony `{{personaPublicFace}}`. Zobacz [Makra promptów](../prompts/macros.md#identity-character-and-persona-macros). W grupowym czacie Roleplay w trybie Individual opcja **Others' Public Faces** wysyła je w turach pozostałych postaci. Zobacz [Dodatkowe ustawienia trybu Individual](../chats/group-chats.md#more-individual-settings). Agent ze źródłem **Characters** lub **Persona** ustawionym na **Public Face** czyta to pole zamiast karty. Zobacz [Inne ustawienia](../agents/custom-agents.md#other-settings). Przy włączonym **Send Public Faces** funkcja Impersonate w Roleplay czyta to pole zamiast karty. Zobacz [Ustawienia Impersonate](../chats/guided-and-impersonate.md#the-impersonate-settings). W przypadku persony opcja **Send Public Face** (wysyłanie publicznego wizerunku) w czacie Roleplay wysyła to pole zamiast reszty karty persony. Zobacz [Wysyłanie tylko publicznego wizerunku](choosing-your-persona.md#send-only-your-public-face).

Sekcja **Wygląd** ma dwie zakładki: **Proza** i **Tagi obrazów**. **Proza** to sam tekst opisu wyglądu. **Tagi obrazów** zawierają krótkie tagi do promptów obrazów, na przykład słowo wyzwalające LoRA (słowo kluczowe, które włącza własny styl obrazu). Wpisanie tagów zaznacza **Używaj do promptów obrazów**, a kropka na zakładce pokazuje, że są używane. Gdy to pole jest zaznaczone, a tagi wpisane, prompty obrazów używają ich dokładnie w zapisanej formie, a proza zostaje jako kontekst w tle. Odznacz je, żeby zachować tagi bez używania ich: prompty obrazów wracają wtedy do zakładki **Proza**. Z tagów wypełnia się też wstępnie prompt awatara AI. Narrator zawsze widzi tekst z zakładki **Proza**. Zakładka **Obrazy** odsyła tutaj przyciskiem **Przejdź do wyglądu**. Zakładka ma własną różdżkę. Zobacz [Tagi obrazów z różdżki](#image-tags-from-the-wand).

Pod tagami pole **Negative tags** wymienia to, czym postać nigdy nie może być narysowana, na przykład `bangs` dla postaci, której długie włosy na obrazach wciąż dostają grzywkę. Pole dzieli z tagami ustawienie **Używaj do promptów obrazów**: wpisanie negatywnych tagów też je zaznacza. Gdy tagi powyżej są puste, prompty obrazów nadal używają zakładki **Proza**, a do niej dodają negatywne tagi. To, dokąd trafiają, zależy od obrazu:

- **NovelAI z promptami poszczególnych postaci**: do osobnego promptu negatywnego tej postaci, więc pozostałe postacie zachowują swoje grzywki.
- **Tylko ta postać na obrazie** (ilustracja, selfie, awatar, portret z trackera): do promptu negatywnego obrazu.
- **Kilka postaci na innym modelu obrazów**: pomijane we wspólnym prompcie negatywnym, który dotknąłby wszystkich. Agent Illustrator nadal usuwa te cechy z obrazu.

W agencie Illustrator zależą one od ustawienia **Attach Card Appearance**. Zobacz [Agent Illustrator](../media/illustrator-agent.md).

Sekcja **Dialogue & Greetings** ustala, jak zaczyna się czat i jak brzmi postać:

- **First Message**. Wiadomość otwierająca nowy czat w trybie Roleplay. Czaty w trybach Conversation i Game nie zaczynają się od powitania.
- **Alternate Greetings** (alternatywne powitania). Dodatkowe wiadomości otwierające. Przy rozpoczynaniu czatu w trybie Roleplay można wybrać, której użyć. Kontrolki w górę i w dół zmieniają ich kolejność, a X usuwa wybrane powitanie.
- **Example Dialogue**. Przykładowe wymiany zdań, które uczą głosu postaci. Wymiany rozdzielaj znacznikiem `<START>`, a jako symboli zastępczych używaj `{{user}}` i `{{char}}`.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

Powitania i przykładowe wiadomości mogą pokazywać obrazy z galerii postaci. Zobacz [Ponowne używanie obrazu z galerii w wiadomościach i powitaniach](galleries.md#reuse-a-gallery-image-in-messages-and-greetings). Gdy powitania pokazują obrazy z innych stron internetowych, przycisk **Save images locally** (zapisanie obrazów lokalnie) zachowuje ich kopię w galerii. Zobacz [Zapisywanie obrazów z sieci w powitaniach](galleries.md#save-web-images-from-greetings).

<a id="write-a-card-field-with-the-wand"></a>

### Generowanie pola karty różdżką

Nad polami **Summary**, **Description**, **Personality**, **Backstory**, **Appearance** (obie zakładki), **Scenario**, **Public Face**, **Example Dialogue**, **First Message** i każdym **Alternate Greeting** znajduje się przycisk z samą ikoną różdżki. Jego podpowiedź podaje nazwę pola, które wypełnia.

Zanim zaczniesz: skonfiguruj działające połączenie tekstowe. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

1. Wpisz w polu pomysły, które chcesz zachować, na przykład `smart, scientist, handsome`, albo zostaw je puste.
2. Uzupełnij inne pola karty, które AI ma wykorzystać jako punkt odniesienia. Nie musisz najpierw zapisywać.
3. Kliknij różdżkę danego pola. Marinara prosi o 100–300 słów dla tego pola, traktując twój tekst jako punkt wyjścia. Dla pola Example Dialogue prosi o przykładowe wymiany zdań. **First Message** i każde **Alternate Greeting** proszą o jedną wiadomość otwierającą, która zostawia ci miejsce na odpowiedź. W polu **Public Face** nie ma limitu słów. Różdżka przepisuje resztę karty, pomijając prywatne informacje, więc długość zależy od karty. Na zakładce **Tagi obrazów** pola **Wygląd** różdżka zamienia zamiast tego wygląd z karty na jeden wiersz tagów obrazów. Zobacz [Tagi obrazów z różdżki](#image-tags-from-the-wand).
4. Popraw wynik, a potem kliknij **Save**.

Różdżka używa domyślnego połączenia tekstowego agentów, a jeśli go nie ma, domyślnego połączenia tekstowego. Skonfigurowane zapasowe połączenie agentów nadal obowiązuje.

Różdżka zastępuje tylko wybrane pole w niezapisanej wersji roboczej. Jeśli generowanie się nie powiedzie, twój tekst zostaje. Jeśli podczas oczekiwania edytujesz to pole albo przełączysz się na inną kartę, spóźniony wynik nie nadpisze twojej pracy. Do używania różdżki nie potrzebujesz asystentki Professor Mari.

<a id="image-tags-from-the-wand"></a>

#### Tagi obrazów z różdżki

Różdżka na zakładce **Tagi obrazów** pola **Wygląd** tworzy tagi z opisu wyglądu na karcie, głównie z samego pola **Wygląd**. Zaznacza **Używaj do promptów obrazów**.

- Tagi już wpisane w polu, których opis wyglądu nie wyjaśnia, na przykład słowo wyzwalające LoRA, pozostają dokładnie w zapisanej formie na początku wiersza.
- Za nimi pojawiają się nowe tagi: `1girl`, `1boy` lub `1other`, a potem trwałe cechy: budowa ciała, włosy, oczy, skóra, twarz i znaki szczególne. Gdy nie zachowano żadnych tagów, wiersz zaczyna się od `1girl`, `1boy` lub `1other`.
- Nowe tagi są po angielsku, małymi literami, w stylu znanym modelom obrazów z Danbooru (serwisu z obrazami anime, na którego tagach uczyło się wiele modeli), oddzielone przecinkami.
- Nowe tagi opisują tylko cechy podane w karcie. Pomijają ubrania, wyrazy twarzy, pozy i miejsca, bo te zmieniają się między scenami.

Tagi pochodzą z modelu, a nie z listy rzeczywistych tagów Danbooru, więc mogą być sformułowane w sposób nieznany twojemu modelowi obrazów. Sprawdź wiersz i popraw go przed zapisaniem.

## Dodawanie awatara

Awatar to obrazek pokazywany przy postaci na czacie i w bibliotece.

### Wgranie obrazka

1. Kliknij kafelek awatara w nagłówku edytora.
2. Wybierz plik obrazu. Nowy obrazek pojawia się od razu.

Kiedy postać ma już awatar, na zakładce **Metadata** pojawia się narzędzie do kadrowania awatara. Dzięki niemu przesuniesz albo przybliżysz obrazek w kółku albo usuniesz awatar.

### Generowanie awatara przez AI

Zanim zaczniesz: dodaj połączenie do generowania obrazów. Przycisk awatara AI pojawia się dopiero wtedy, gdy takie połączenie istnieje. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

1. Najedź na kafelek awatara i kliknij przycisk różdżki. Otwiera się okno **Generate Character Avatar** (generowanie awatara postaci).
2. Wybierz połączenie w polu **Image Generation Connection** (połączenie do generowania obrazów).
3. Przejrzyj lub popraw pole **Prompt awatara**. Prompt zaczyna się od tagów z zakładki **Tagi obrazów** w sekcji **Wygląd**, gdy zaznaczono **Używaj do promptów obrazów** i wpisano tagi. W przeciwnym razie korzysta z pola **Wygląd**, potem **Opis**, a potem **Osobowość**, zależnie od tego, które pierwsze zawiera tekst.
4. Jeśli karta ma już awatar, można zaznaczyć pole wyboru **Use current avatar as a reference** (użycie bieżącego awatara jako referencji).
5. Kliknij **Generate** (generuj). Żeby spróbować ponownie, kliknij **Regenerate**.
6. Kiedy wynik ci się podoba, kliknij **Use Avatar** (użycie awatara).

Rozmiar obrazka pochodzi z rozmiaru obrazów **Portraits** (portrety) w ustawieniach generowania obrazów. Domyślnie wynosi 1024 na 1024. Jeśli opcja **Expose media prompts before sending** jest włączona, przed każdym żądaniem pojawia się krok przeglądu promptu.

## Zakładka Voice

Zakładka **Voice** (głos) ustala, jak brzmi postać, kiedy funkcja Text to Speech (synteza mowy) czyta jej wypowiedzi na głos.

- **Voice**. Głos tej postaci. Zmiana zapisuje się od razu, bez klikania **Save**. To samo ustawienie co wiersz tej postaci w ustawieniach zadania **Voice** w panelu **Connections**. Puste pole oznacza głos domyślny. Jeśli karta o pasującej nazwie, na przykład oryginał kopii AU, ma głos, w pustym polu widać nazwę tego głosu, bo ta karta również z niego korzysta.
- **Preview** (Odsłuchaj). Odtwarza krótką kwestię tym głosem. Pada w niej nazwa postaci albo, jeśli jest ustawiona, nazwa z pola **Phonetic name** (nazwa fonetyczna).
- **Phonetic name**. Opcjonalny zapis, który służy wyłącznie do poprawienia wymowy. Należy do karty, więc kliknij **Save**, żeby go zachować.

Kiedy funkcja Text to Speech jest wyłączona albo wszystkie postacie mają jeden wspólny głos, w miejscu pola **Voice** pojawia się krótka uwaga. Przy jednym wspólnym głosie uwaga proponuje przycisk **Use a voice per character** (osobny głos dla każdej postaci). Przycisk **Open Text to Speech settings** (otwarcie ustawień syntezy mowy) otwiera ustawienia zadania **Voice** w panelu **Connections**. Zobacz [Konfiguracja syntezy mowy (TTS)](../media/tts-setup.md).

## Zakładka Advanced

Zakładka **Advanced** zbiera ustawienia promptu. Przy zwykłej postaci zostaw je puste. Działają w trybach Conversation, Roleplay i Game. Preset trybu Conversation albo Game zmienia otaczający prompt, ale nie wyłącza pól Post-History Instructions ani Depth Prompt danej postaci.

- **System Prompt**. Instrukcje dla konkretnej postaci, dodawane przez blok postaci w aktywnym presecie, kontekst postaci w trybie Conversation albo kartę postaci w trybie Game. Nie zastępuje głównego promptu systemowego czatu.
- **Post-History Instructions**. Tekst umieszczany po historii czatu, tuż przed tym, jak AI zacznie pisać, na przykład "Stay in character".
- **Depth Prompt**. Tekst wstawiany do historii czatu. **Depth** (głębokość) to liczba wiadomości wstecz: 0 oznacza miejsce tuż za ostatnią wiadomością. Domyślnie 4. **Role** (rola) to **System**, **User** albo **Assistant**. Domyślnie System.

Sekcja **Regex Scripts** zbiera skrypty typu znajdź i zamień, działające tylko dla tej jednej postaci. Zobacz [Skrypty regex](../extending/regex-scripts.md).

<a id="use-an-alternative-field-in-selected-chats"></a>

## Alternatywne pola w wybranych czatach

Alternatywne pole nadaje tej samej postaci inny opis, wygląd, historię lub inny szczegół w wybranych czatach, a wszystkie pozostałe czaty zachowują oryginał. Pod każdym z siedmiu pól karty jest przycisk **Add Alternative Field** (dodaj alternatywne pole).

1. Kliknij **Add Alternative Field** pod polem, które chcesz zmienić. Marinara kopiuje tekst pola do nowego wariantu.
2. Opcjonalnie: kliknij jego tytuł, na przykład **Backstory alternative 1** (Historia postaci – alternatywa 1), i wpisz nazwę, na przykład `Young`. Nazwa może mieć najwyżej 60 znaków. Zostaw nazwę pustą, żeby zachować numerowany tytuł.
3. Edytuj wariant. Ma własną różdżkę, która traktuje tekst wariantu jako punkt wyjścia i nie zmienia oryginalnego pola.
4. Otwórz **Active in 0 chats** (aktywne w 0 czatach) i zaznacz czaty, które mają go używać. Lista zawiera tylko czaty z tą postacią.
5. Kliknij **Save**.

Wariant można też wybrać z poziomu czatu. Otwórz **Chat Settings** (ustawienia czatu) i rozwiń **Card Field Alternatives** (alternatywne pola karty). Sekcja wymienia personę czatu i każdą postać w czacie, która ma warianty, z osobnym menu dla każdego pola. Wybierz **Original** (oryginał) albo wariant po nazwie. Karta zapisuje się od razu, a wybór obowiązuje od następnej odpowiedzi. Sekcja jest ukryta, gdy nic w czacie nie ma wariantów.

Zasady:

- Czat może używać tylko jednego wariantu danego pola. Zaznaczenie czatu w innym wariancie albo wybranie innego wariantu w Chat Settings przenosi go tam.
- Bez zaznaczonych czatów wariant pozostaje nieaktywny na później.
- Pusty wariant czyści to pole w swoich czatach.
- Wariant pola **Wygląd** ma własne zakładki **Proza** i **Tagi obrazów** oraz własne **Negative tags**. W jego czatach jego tagi i negatywne tagi zastępują te z karty. Gdy tagi wariantu są puste lub odznaczone, prompty obrazów używają prozy wariantu, nigdy tagów karty. Nowy wariant kopiuje też tagi karty. Jego zakładka **Tagi obrazów** ma własną różdżkę, która odczytuje prozę i tagi wariantu.
- Nadpisania scenariusza i wyglądu do obrazów ustawione dla konkretnego czatu nadal mają pierwszeństwo.
- Warianty pola **Summary** pozostają metadanymi i nie trafiają do AI.
- Jeśli postać opuści czat, jej przypisanie zostaje wstrzymane i wznawia się po ponownym dodaniu postaci.
- Eksport, import i duplikowanie karty oraz konwersja między postaciami a personami zachowują tekst wariantów, ale czyszczą zaznaczenia czatów. Kopie zapasowe całego profilu zachowują zaznaczenia.

Aby usunąć wariant, kliknij jego przycisk kosza, potwierdź **Delete** (usunięcie), a potem kliknij **Save**. Jego czaty wracają do oryginalnego pola. Usunięcie wariantu nigdy nie usuwa oryginalnego pola.

<a id="dress-a-character-with-the-wardrobe"></a>

## Ubieranie postaci przy użyciu garderoby

Sekcja **Wardrobe** (garderoba) znajduje się tuż pod **Appearance** na zakładce **Card**. Przechowuje warianty wyglądu, które można wybrać w czacie bez kopiowania całego pola Appearance:

- **Strój** uzupełnia Appearance. W czatach, w których postać go nosi, AI czyta Appearance, a po nim `Outfit (name): …`.
- **Przemiana** zastępuje Appearance, na przykład postacią wilkołaka, wzmocnioną formą albo przebraniem. AI czyta `Form (name): …` zamiast Appearance, a wraz z nim znika domyślny strój. Strój wybrany w czacie nadal można nałożyć na przemianę.

Element bez prozy też się liczy. AI czyta zamiast niej jego opis, a przy braku opisu zaznaczone tagi obrazów, na przykład `Outfit (Pyjamas): striped flannel pyjamas`, albo `Current outfit: name`, gdy nie ma żadnego z tych tekstów. Przemiana bez prozy nie zastępuje Appearance: wygląd z karty i domyślny strój pozostają, a po nich pojawia się wiersz przemiany. Wariant wyglądu zawierający tylko nazwę i folder sprite'ów nie przepada.

Nic się nie zmienia, dopóki nie wybierzesz elementu w czacie, więc zwykła gra działa jak wcześniej. Jedynym wyjątkiem jest opisany niżej **domyślny strój**.

1. Kliknij **Add outfit** (dodanie stroju) albo **Add transformation** (dodanie przemiany).
2. Opcjonalnie: kliknij jego tytuł, na przykład **Outfit 1** (strój 1), i wpisz nazwę, na przykład `Pyjamas`. Nazwy mogą mieć do 60 znaków.
3. Opcjonalnie: wpisz jednowierszowy opis **Description**, na przykład `white terry bathrobe`, do 120 znaków. Pojawia się pod menu elementu w **Chat Settings › Wardrobe** (ustawienia czatu, garderoba), a Character Tracker czyta go, żeby wybrać element. Fabuła widzi go w krótkim przypomnieniu `<current_wardrobe>`, gdy element jest używany albo przywoła go tag będący słowem kluczowym (zobacz **Keyword tags** (tagi będące słowami kluczowymi) poniżej).
4. Napisz, jak wygląda, na zakładce **Prose** (proza) albo wpisz kilka słów i pozwól różdżce dokończyć opis (zobacz **Dokończ element różdżką** poniżej). Możesz w każdej chwili przełączyć między **Outfit** (strój) a **Transformation** (przemiana). Przycisk **?** obok przełącznika wyjaśnia obie opcje.
5. Opcjonalnie: otwórz **Image tags** (tagi obrazów) i dodaj tagi oraz **Negative tags** do promptów obrazów, tak jak w Appearance.
6. Opcjonalnie: wybierz folder sprite'ów w sekcji **Sprites**, na przykład `Pyjamas`. Menu wymienia foldery wyrazów twarzy i całych sylwetek; folder twarzy i folder całych sylwetek o tej samej nazwie stanowią jedną opcję, a folder zawierający tylko jeden rodzaj informuje o tym, na przykład `Beach (full-body only)`. Foldery twórz na zakładce **Images**, w sekcji **Sprites**.
7. Opcjonalnie: otwórz **Images** i kliknij **Add image** (dodanie obrazu), aby dodać do czterech obrazów wariantu wyglądu, każdy z podpisem, lub **Generate with AI** (wygeneruj z AI), aby narysować obraz (zobacz **Wygeneruj obraz elementu** poniżej).
8. Opcjonalnie: w polu **Tags** wpisz etykiety, na przykład `date, sportswear`, i naciśnij Enter albo kliknij **Add**. Lista pod polem podpowiada tagi z pozostałych elementów karty. Kliknij tag, żeby stał się **słowem kluczowym**: podświetli się i pokaże klucz. Zobacz **Keyword tags** poniżej.
9. Opcjonalnie, tylko dla strojów: kliknij gwiazdkę obok przycisku usuwania, żeby ustawić **domyślny strój** karty. Tylko jeden strój może być domyślny; oznaczenie innego przenosi to ustawienie.
10. Kliknij **Save**.

**Dokończ element różdżką**: różdżka na końcu wiersza **Prose** i **Image tags** otwartego elementu przerabia właśnie ten element. Nie tworzy nowego. Utwórz element, wpisz kilka szczegółów, na przykład nazwę `outfit a for beach` i wiersz prozy, po czym kliknij różdżkę. Na zakładce **Prose** zapisuje nazwę, **Description** i prozę na podstawie wpisanych danych. Jako punkt odniesienia bierze **Description** i **Appearance** karty. Strój zawiera tylko to, co postać nosi lub trzyma przy sobie, a przemiana opisuje cały zmieniony wygląd. Gotowa nazwa, taka jak `Beach bikini set`, pozostaje bez zmian. Robocza zostaje zastąpiona. Na zakładce **Image tags** różdżka wpisuje tagi elementu: tagi ubioru dla stroju, bo ciało opisują już tagi karty, albo tagi całego wyglądu dla przemiany, bo zastępują one tagi karty. Istniejące tagi, których nie wyjaśnia tekst elementu, na przykład wyzwalacz LoRA, pozostają na początku. **Negative tags** się nie zmieniają. Różdżka używa tego samego połączenia co różdżka karty (zobacz [Uzupełnij pole karty różdżką](#write-a-card-field-with-the-wand)) i zmienia tylko niezapisany szkic. Jeśli w trakcie działania zmienisz te pola lub przełączysz kartę, spóźniony wynik nie nadpisze twojej pracy.

**Wygeneruj obraz elementu**: w **Images** elementu kliknij **Generate with AI**. Otworzy się generator awatara z kadrem od stóp do głów, aby pokazać cały strój. Prompt uzupełnia się tak, jakby wysłał go czat używający tylko tego elementu: **Appearance**, a po nim strój, lub sama przemiana. Jeśli karta używa tagów obrazów, trafiają do promptu one wraz z tagami negatywnymi. Awatar karty jest dostępny jako odniesienie dla podobieństwa. Kliknij **Add to Pictures** (dodaj do obrazów), aby dodać wynik do obrazów elementu. Możesz dopisać podpis lub zaznaczyć **Avatar while worn**.

**Domyślny strój** to ubiór postaci w czacie, w którym nie wybrano stroju, na przykład jej zwykłe ubrania. Działa jak wybrany strój: AI czyta go po Appearance, a jego tagi obrazów, folder sprite'ów i obrazy referencyjne są używane. Jest jednak dyskretny: wybrany strój jest też powtarzany AI po historii czatu, żeby narrator o nim nie zapomniał, a domyślny nie, więc fabuła może swobodnie zmieniać ubrania. Wybranie innego stroju w czacie go zastępuje; ponowne wybranie **Default (name)** (domyślny strój z nazwą) go przywraca. **None** (brak) całkowicie zdejmuje strój, także domyślny, więc czat czyta Appearance z karty tak, jak zapisano. Używana przemiana z prozą również zdejmuje domyślny strój, bo wnosi własny wygląd, z ubraniem albo bez. Menu wymienia też domyślny strój pod jego własną nazwą: wybrany tam staje się pełnym strojem, wraz z przypomnieniem, i pozostaje pod każdą przemianą.

**Keyword tags** przywołują stroje i przemiany, które postać ma, ale których nie używa, gdy pasują do rozwoju fabuły. Gdy w jednej z dwóch ostatnich wiadomości pojawi się słowo kluczowe (jako cały wyraz, bez względu na wielkość liter), notatka `<current_wardrobe>` wymienia ten element z opisem, na przykład `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` albo `Forms Miyu can take that fit the scene, to use only if the story calls for one`. Wymienia najwyżej trzy elementy na postać w każdej turze; gdy pasuje więcej, na przykład kilka strojów `casual`, pojawiają się na zmianę. Używane już elementy nigdy nie są wymieniane, a same tagi nigdy nie docierają do AI.

Żeby wybrać ubiór postaci w czacie, otwórz **Chat Settings** (ustawienia czatu) i rozwiń **Wardrobe**. Każda postać i persona z elementami garderoby dostaje menu **Outfit**, a gdy karta zawiera przemianę, także menu **Form** (forma). Wybierz **None**, żeby zdjąć strój, albo **Original** (pierwotna forma), żeby usunąć przemianę. Gdy karta ma domyślny strój, menu zawiera też **Default (name)**, czyli strój używany w czacie do czasu innego wyboru, i ten sam strój pod własną nazwą jako pełny wybór. Gdy wybrana jest przemiana z prozą, menu zaczyna zamiast tego od **None**, ponieważ przemiana zdejmuje dyskretny strój domyślny. Każde menu czyści tylko swój wybór, więc po wyczyszczeniu obu karta wraca do zapisanego wyglądu. Wybór zapisuje się w czacie, nie na karcie, i obowiązuje od następnej odpowiedzi.

Character Tracker może zmieniać za ciebie strój i formę. Włącz **Change outfits and forms from the story** (zmiana strojów i form na podstawie fabuły) w jego ustawieniach **Wardrobe**. Gdy w odpowiedzi postać zmienia ubranie albo przechodzi przemianę, tracker wybiera pasujący strój lub formę z jej garderoby, a krótka notatka informuje o zmianie. Może też zdjąć strój, gdy żaden nie opisuje ubrania (szlafrok po prysznicu): postać nosi wtedy to, co tracker zapisze w jej polu **Outfit**, bez dodatkowego stroju domyślnego. Podanie nazwy domyślnego stroju przywraca go dyskretnie, a przy przemianie z prozą nakłada go jako wybrany strój. Zakończenie przemiany przywraca pierwotną formę. Tracker zmienia personę tylko wtedy, gdy jest też postacią czatu. Aby zmieniać jej strój i formę w ten sam sposób, włącz to samo ustawienie w **Persona Stats**. Gdy persona jest też jedną z postaci czatu, nadal zajmuje się nią Character Tracker. Nazwa niepasująca do żadnego elementu zachowuje bieżący wybór. Zablokuj pole **Outfit** postaci w trackerze, żeby zachować jej strój, albo pole **Appearance**, żeby zachować formę. Narrator widzi nowy strój od następnej odpowiedzi. Swipe albo ponowne wygenerowanie odpowiedzi nie cofa zmiany; wybierz ponownie strój w **Wardrobe**, jeśli chcesz go przywrócić.

Jak korzystają z tego prompty obrazów:

- Gdy karta używa **Image tags**, zaznaczone tagi stroju trafiają po nich. Bez zaznaczonych tagów dodawana jest zamiast nich proza stroju. Jego **Negative tags** są dodawane do tagów karty.
- Zaznaczone tagi przemiany i jej tagi negatywne zastępują tagi karty. Bez nich prompty obrazów korzystają z prozy przemiany, nigdy z tagów karty. Przemiana bez prozy i zaznaczonych tagów zachowuje tagi karty.
- Opis sceny, także wiersz stroju z agenta Character Tracker, nadal ma pierwszeństwo przed garderobą.

Jak korzystają z tego sprite'y: gdy postać w czacie używa elementu z folderem sprite'ów, czat pokazuje sprite'y tego folderu i folderu drugiego rodzaju (wyrazy twarzy albo całe sylwetki) o tej samej nazwie, od chwili wybrania elementu. **Expression Engine** też z nich wybiera. Przy stroju wyraz twarzy nieobecny w folderze pochodzi ze sprite'ów poza folderami albo z innego folderu. Przemiana pokazuje tylko sprite'y ze swojego folderu; dopiero gdy nie ma w nim twarzy albo całych sylwetek, dany rodzaj pochodzi z pozostałych sprite'ów. Przy jednoczesnej przemianie i stroju wygrywa folder przemiany. Usunięty folder liczy się jako brak folderu. Awatar 2D zbudowany ze sprite'ów korzysta z tego samego folderu, a zapisana konfiguracja PNGTuber pokazuje wersję każdej twarzy z tego folderu, jeśli taka istnieje.

Jak korzysta z tego narrator: w czacie, w którym coś jest używane, prompt kończy się krótką notatką `<current_wardrobe>` po historii czatu. Podaje ona każdą używaną przemianę i strój w jednym krótkim wierszu, z opisem albo początkiem prozy (na przykład `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`), dla postaci i persony, oraz mówi, że forma zmienia wygląd postaci, a strój zastępuje ubranie w tym wyglądzie. Pełny wygląd pozostaje w Appearance. Potem pojawiają się elementy przywołane przez **Keyword tags**. Czaty, w których nic nie jest używane i nie pasuje żadne słowo kluczowe, nie dostają notatki. Żeby umieścić ją gdzie indziej w trybie Roleplay, dodaj do [presetu](../prompts/presets.md) znacznik **Current Wardrobe** (bieżąca garderoba) i przeciągnij go tam; ukryj znacznik, żeby pominąć notatkę.

Gdy element nie jest używany, jego folder nie bierze udziału w zwykłym wyborze agenta Expression Engine: zwykłe `neutral` pokazuje `neutral` spoza folderów, nie `neutral_white` stroju. Silnik nadal widzi te sprite'y i może wybrać jeden po pełnej nazwie, a wyraz twarzy obecny tylko w tym folderze nadal jest używany. Foldery niepowiązane z żadnym elementem działają jak wcześniej. W **Images › Sprites** (obrazy, sprite'y) powiązany folder pokazuje plakietkę, na przykład **Outfit · White Raven** (strój White Raven); kliknij ją, żeby otworzyć ten element w sekcji Wardrobe. W samym elemencie **Show White Raven in Sprites** (pokazanie White Raven w sekcji Sprites) pod selektorem folderu otwiera folder.

Jak korzystają z tego obrazy referencyjne: przy włączonym **Send Avatar References** (wysyłanie awatarów jako referencji) agent Illustrator, selfie i klipy (oprócz klipu zaczynającego się od awatara) wysyłają obrazy referencyjne używanego stroju po awatarze albo arkuszu Character Sheet, a pierwszy obraz referencyjny przemiany zamiast nich. Obraz z wyłączonym **Reference for image generation** (obraz referencyjny do generowania obrazów) nigdy nie jest wysyłany (zobacz niżej). W agencie Illustrator podlegają ustawieniu **Reference pictures go to** (odbiorca obrazów referencyjnych), więc model piszący prompty też może je zobaczyć (zobacz [Agent Illustrator](../media/illustrator-agent.md)); selfie zawsze wysyłają je do modelu obrazów, tak jak awatar. Własny obraz każdej postaci ma pierwszeństwo; obrazy strojów zajmują pozostałe miejsca. Usługa obrazów zaczynająca obraz od pierwszego obrazu referencyjnego, na przykład Stability AI, dostaje tylko pierwszy obraz referencyjny przemiany. Klip, którego pierwszą klatką jest awatar, nie wysyła obrazów garderoby: zaczyna od awatara albo, przy jego braku, sprite'a. Ponowne generowanie obrazu wysyła te same obrazy jeszcze raz, w zakresie przyjmowanym przez używane do tego połączenie: połączenie zaczynające od pierwszego obrazu referencyjnego dostaje tylko obrazy przemiany. Eksportowane karty zawierają te obrazy. Na NovelAI V5 zaznacz **Only the outfit** (tylko strój) pod obrazem stroju, gdy ubrania nosi na nim ktoś inny: NovelAI bierze wtedy ubranie, a nie twarz tej osoby (zobacz [Dostawcy obrazów](../media/image-providers.md)).

**Obraz jako awatar**: otwórz **Images** stroju albo przemiany. Możesz też kliknąć okrągły obraz w wierszu elementu, żeby je otworzyć. Pod jednym obrazem zaznacz **Avatar while worn** (awatar podczas używania). Żeby wykadrować go jak awatar, kliknij **Adjust crop** (dostosowanie kadrowania). W czacie używającym elementu ten obraz zastępuje awatar postaci albo persony. Pojawia się obok wiadomości (także starszych), w nagłówku czatu i na portretach trackera. Karta zachowuje własny awatar: biblioteka pokazuje zwykły, a każdy inny czat podlega własnym wyborom garderoby. Decyduje używana przemiana. Pokazuje własny oznaczony obraz albo zwykły awatar, jeśli go nie ma, nawet gdy strój pod nią ma taki obraz. Niektóre rzeczy nadal mają pierwszeństwo. Sprite'y wyrazów twarzy tam, gdzie zastępują awatary (**Expression Avatars** (awatary z wyrazami twarzy), **Use expression sprites for tracker portraits** (sprite'y wyrazów twarzy jako portrety trackerów)). Tak samo portret sceny ustawiony w trackerze. Lista czatów i powiadomienia zachowują zwykły awatar.

**Awatar albo obraz referencyjny, osobno dla każdego obrazu**: każdy obraz ma też domyślnie włączone **Reference for image generation**. Odznacz je przy obrazie, który ma być tylko awatarem: nigdy nie trafi wtedy do generowania obrazów. Te dwa zastosowania są niezależne, więc czysty portret może być awatarem, a arkusz postaci z kilkoma widokami obrazem referencyjnym. Przy przemianie jej pierwszy obraz będący obrazem referencyjnym zastępuje awatar albo Character Sheet przy generowaniu obrazów.

Jak używane są tagi: oznaczają elementy dla ciebie i agentów (nie zmieniają kolejności) i nigdy nie są wysyłane do AI ani promptów obrazów. Zwinięty element pokazuje tagi pod nazwą. Element przyjmuje do 20 tagów po najwyżej 40 znaków; tag różniący się od istniejącego tylko wielkością liter jest pomijany. Pakiety agentów mogą wyświetlać elementy z tagami i wybierać po tagu, na przykład strój z tagiem `date`, oraz zmieniać tagi elementu bez ruszania reszty karty. **Professor Mari** też może je czytać i zapisywać.

Presety mogą umieszczać sam strój za pomocą `{{outfit}}` i `{{personaOutfit}}`. Makra są puste, gdy nic nie jest używane. Appearance zawiera już strój, więc większość presetów nie potrzebuje żadnego z nich.

Żeby usunąć element, kliknij przycisk kosza, potwierdź **Delete** (usunięcie), a potem **Save**. Czaty, w których go wybrano, przestają go używać; drugi wybór pozostaje.

<a id="version-history"></a>

## Historia wersji

Gdy przełącznik **Automatic versioning** jest włączony, każdy zapis może dołożyć migawkę do panelu **Version history** na zakładce **Metadata**. Do tego czasu panel pokazuje tekst `Previous card states will appear here after the next edit.` Licznik podaje liczbę zapisanych migawek. Aktualizacja postaci z nowszej karty zawsze najpierw zapisuje migawkę, nawet przy wyłączonym przełączniku. Zobacz [Aktualizowanie posiadanej postaci](import-export.md#update-a-character-you-already-have).

Porównanie zapisanej wersji z bieżącą kartą:

1. Otwórz zakładkę **Metadata**.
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

Na czacie w trybie Roleplay opcjonalny agent może zaproponować drobne poprawki w polach karty na podstawie sceny. Otwiera się wtedy okno **Review Character Card Updates** (przegląd zmian w karcie postaci), w którym decydujesz, co zostaje. Przy każdej proponowanej zmianie:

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
- [Importowanie i eksportowanie kart postaci](import-export.md)
- [Porządkowanie biblioteki postaci](library-organization.md)
