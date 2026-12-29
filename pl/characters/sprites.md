# Sprite'y postaci (wyrazy twarzy i całe sylwetki)

Sprite to obrazek postaci dla jednego nastroju, na przykład radości albo smutku. Marinara wyświetla go jako pływającą grafikę nad sceną czatu. Wgraj własne sprite'y, wygeneruj je przy pomocy AI, wyczyść ich tło i ustal, jak mają się pojawiać.

Zanim zaczniesz: nazwij każdy plik tak jak nastrój, na przykład `happy.png`, żeby Marinara mogła go wybrać. Na czacie w trybie Roleplay sprite'y wymagają też włączonego agenta **Expression Engine** (pomocnika, który wybiera sprite'a). Zobacz [Jak sprite'y pokazują się na czacie](#how-sprites-show-up-in-your-chat).

Są dwa rodzaje sprite'ów:

- **Facial expressions** (wyrazy twarzy) to portrety dla nastrojów takich jak radość, smutek albo złość.
- **Full-body** (całe sylwetki) to obrazy całej postaci w pozach takich jak idle, walk albo battle stance.

Sprite'y widać na ekranie w trybie Roleplay mode i Game mode, ale nie w czatach w trybie Conversation. Wgrywać je można w każdym trybie, bo sprite'y postaci są dostępne w każdym czacie. Persona ma tę samą część **Sprites** (sprite'y), która działa w ten sam sposób.

## Gdzie znaleźć sprite'y

1. Otwórz postać (albo personę) w jej edytorze.
2. Otwórz sekcję **Images** (obrazy), a potem kliknij **Sprites** u góry sekcji.
3. Na górze wybierz kategorię: **Facial expressions**, **Full-body** albo **Clips**.

Poniższe sekcje opisują kategorie **Facial expressions** i **Full-body**. Kategoria **Clips** (klipy) należy do funkcji rozmów i pojawia się po jej zainstalowaniu. Zobacz [Rozmowy audio i wideo w trybie Conversation](../conversation/calls.md).

<a id="upload-your-own-sprites"></a>
## Wgrywanie własnych sprite'ów

Można wgrać obrazy PNG, JPEG, GIF, WebP, AVIF i SVG. Najlepiej wyglądają pliki PNG z przezroczystością, bo puste miejsce wokół postaci pozostaje przezroczyste. Nieprawidłowy obraz podany jako zamiennik zostaje odrzucony, a zapisany sprite zostaje bez zmian.

### Wgrywanie jednego lub kilku sprite'ów

1. Otwórz **Images → Sprites** i wybierz **Facial expressions** albo **Full-body**.
2. Kliknij **Add sprites** (dodawanie sprite'ów).
3. Kliknij **Upload images** (wgrywanie obrazów), przejdź do swojego folderu i zaznacz znajdujące się w nim obrazy. Można zaznaczyć kilka naraz.
4. W oknie **Import images** (import obrazów) kliknij **Import** (import). **Cancel** (anulowanie) niczego nie dodaje.

<a id="upload-a-whole-folder"></a>

Nazwa każdego pliku staje się nazwą sprite'a (jego etykietą). Żeby później zmienić nazwę, otwórz sprite'a. Nowe sprite'y pojawiają się w siatce, poza folderami. Podfoldery nie są skanowane, więc żeby wgrać cały folder, otwórz go w oknie wyboru plików i zaznacz wszystkie jego obrazy. Żeby uporządkować zaimportowane sprite'y, użyj przycisku **New folder** (nowy folder).

Aby dodać jeden sprite z typowym wyrazem twarzy, kliknij nazwę obok **Quick add:** (Szybkie dodawanie:) w **Add sprites** i wybierz obraz.

Jeśli to nie zadziałało: nieudany lub częściowy import zgłasza błąd zamiast sukcesu z zerem obrazów. Sprawdź typy plików wymienione wyżej.

<a id="name-variants"></a>
### Warianty nazw

| Nazwa pliku | Co oznacza |
| --- | --- |
| `happy_01.png`, `happy_blush.png` | Dwa obrazki happy. Obie nazwy zacznij od `happy_`. |
| `happy_pajamas.png` | Happy, w piżamie. Najpierw wpisz nastrój, potem strój. |
| `angry_formalwear_soaked_01.png` | Angry, strój wizytowy, przemoczenie. Liczba na końcu oznacza tylko kolejną wersję tego samego obrazka. |

Agent Expression Engine widzi zarówno wyraz twarzy (`happy`), jak i pełną nazwę (`happy_pajamas`). Jeśli żaden sprite nie pasuje do wszystkich słów, najpierw pomijane jest ostatnie słowo. Gdy więc brakuje sprite'a `happy_pajamas_wounded`, używany jest sprite `happy_pajamas`, a potem dowolny sprite happy.

<a id="how-sprites-show-up-in-your-chat"></a>
## Jak sprite'y pokazują się na czacie

O tym, kiedy i jak pojawiają się sprite'y, decydujesz w ustawieniach czatu, a nie w edytorze postaci.

### Roleplay mode

W trybie Roleplay sprite'ami steruje agent Expression Engine. Agent to pomocnik, który działa równolegle z odpowiedziami. Zobacz [Agenci: pomocnicy AI w czatach](../agents/agents-overview.md). Expression Engine odczytuje nastrój każdej wiadomości i dobiera pasujący sprite z wyrazem twarzy. Dodaj go do czatu, a jeśli go nie masz, zainstaluj go z sekcji **Agent organizer** (organizowanie agentów). Zobacz [Agenci do pobrania: przegląd pakietów](../agents/built-in-agents.md#expression-engine).

Żeby sprite'y się pojawiły, muszą być spełnione wszystkie poniższe warunki:

- Agent Expression Engine jest włączony dla czatu.
- Przynajmniej jedna postać albo persona jest wybrana jako właściciel sprite'ów.
- Przynajmniej jedno źródło sprite'ów jest włączone.

Otwórz **Chat settings → Agents** (ustawienia czatu, agenci) i znajdź kafelek **Expression Engine**:

- **Sprite source** (źródło sprite'ów): **Expressions**, **Full-body** albo oba. Domyślnie oba są włączone, a przynajmniej jedno musi zostać włączone.
- **Expression avatars** (awatary z wyrazami twarzy) zastępuje mały awatar przy wiadomości pasującym sprite'em z wyrazem twarzy. Domyślnie jest wyłączone i działa tylko w trybie Roleplay.
- **Only show active sprites** (pokazywanie tylko aktywnych sprite'ów) pokazuje tylko postacie z ostatniego ukończonego wyniku i zostawia bieżące sprite'y widoczne, dopóki powstaje kolejny wynik.

### Game mode

W trybie Game mode sprite całej sylwetki pokazuje się automatycznie dla postaci, która mówi albo walczy. Agent Expression Engine nie jest potrzebny, wystarczą sprite'y całej sylwetki tej postaci. Zobacz [Game mode: pierwsze kroki](../game/getting-started.md).

Postać NPC, która nazywa się dokładnie tak jak jedna z twoich kart postaci, też pokazuje sprite'y tej karty, choć nie dołącza do drużyny. Działa to wyłącznie wtedy, gdy takie imię ma tylko jedna karta. Postać NPC, która jest w drużynie jako własna postać gry, nie pokazuje żadnych sprite'ów. Zobacz [Werbowanie i usuwanie członków drużyny](../game/party-and-npcs.md#recruit-and-remove-party-members).

### Przesuwanie i zmiana rozmiaru sprite'ów

Kiedy właściciel sprite'ów jest już włączony, na kafelku **Expression Engine** pojawia się sekcja **Sprite layout** (układ sprite'ów).

1. Kliknij **Arrange** (rozmieszczanie), a potem przeciągnij każdego sprite'a w wybrane miejsce.
2. Kliknij **Done** (gotowe).

**Reset** czyści twoje pozycje i przywraca układ automatyczny. **Default side** (domyślna strona) to **Left** (lewa) albo **Right** (prawa), a na start ustawiona jest Left. Zmiana tego ustawienia odwraca bieżący układ. **Apply to** (zastosowanie do) pozwala ustawić układ dla wszystkich postaci albo dla jednej.

Rozmiar i stopień przezroczystości ustawiają cztery suwaki. **Expression size** i **Full-body size** działają w zakresie od 5% do 200%. **Expression opacity** i **Full-body opacity** działają w zakresie od 0% do 100%. Rozmiary i krycie startują na 100%.

<a id="generate-sprites-with-ai"></a>
## Generowanie sprite'ów przy pomocy AI

Zanim zaczniesz: dodaj połączenie do generowania obrazów. Do animowanych sprite'ów potrzebne jest też połączenie wideo. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

1. Otwórz **Add sprites** i kliknij **Generate sprite** (generowanie sprite'a). Otwiera się okno **Generate sprites**.
2. Na górze wybierz źródło: **Expressions (portrait)** albo **Full-body**.
3. Wybierz połączenie w polu **Image generation connection** (połączenie do generowania obrazów).
4. Opcjonalnie dodaj **Reference images** (Obrazy referencyjne) albo zaznacz pole wyboru, żeby użyć bieżącego awatara lub [arkusza postaci](#character-sheet) jako referencji. Wysyłane są maksymalnie cztery obrazy, a każde zaznaczone pole liczy się jako jeden. Gdy postać ma już sprite'y, opcja **Użyj zapisanego sprite'a jako obrazu referencyjnego** jest włączona: do żądania dołączana jest jej twarz w spoczynku (neutralna, jeśli taka istnieje), żeby nowe sprite'y wyglądały podobnie do tych, które już masz.
5. Wpisz **Appearance description** (opis wyglądu). To pole jest wymagane, chyba że zaznaczono **Use the character sheet as a reference** (użycie arkusza postaci jako referencji).
6. Opcjonalnie włącz **Transparent sprite background** (Przezroczyste tło sprite'a). Marinara robi tło przezroczyste. Model, który rysuje obrazy z przezroczystym tłem, dostaje takie żądanie, a jego krawędzie pozostają dokładnie takie, jak je narysowano. Każdy inny model rysuje jednolite tło zielone, magentowe albo cyjanowe, które różni się od kolorów z pola **Appearance description** (Opis wyglądu), a Marinara je usuwa. Wiersz pod polem wyboru mówi, który sposób zostanie użyty. To, które modele rysują obrazy z przezroczystym tłem, ustawia się w połączeniu: zobacz [Przezroczyste tła](../media/image-providers.md#transparent-backgrounds).
7. Ustaw **Expression count** (liczba wyrazów twarzy) albo, przy całych sylwetkach, **Pose count** (liczba póz) i wybierz, które wyrazy twarzy albo pozy mają powstać.
8. Opcjonalnie, dla wyrazów twarzy: zaznacz **Oznacz twarze, które nie pasują do przypisanej miny**. [Model decyzyjny odczytujący obrazy](../connections/decision-models.md#features-that-look-at-pictures) ogląda każdą twarz po narysowaniu i oznacza te, które mogą nie oddawać przypisanego wyrazu twarzy, etykietą **Sprawdź**, żeby można było je odznaczyć lub narysować ponownie. Każda twarz zajmuje chwilę. Bez takiego modelu pole jest wyszarzone.
9. Kliknij **Generate**.

Gdy obrazy dotrą, każdy z nich możesz włączyć albo wyłączyć, zmienić mu nazwę i wykadrować. Potem zapisz zaznaczone obrazy w sprite'ach postaci. Jeśli dokładnie jeden zapisany sprite w tej kategorii ma wygenerowaną etykietę, zapis zastępuje jego obraz i zachowuje jego folder oraz uchwyt. Sprite, któremu nadasz inną etykietę, nie zostanie zastąpiony. Przy powtarzających się etykietach w różnych folderach zastąp właściwy sprite ręcznie.

W źródle **Full-body**, jeśli postać ma już portretowe wyrazy twarzy, zaznacz **Match existing expression sprites** (dopasowanie do istniejących sprite'ów z wyrazami twarzy), żeby powstały pozy całej sylwetki odpowiadające każdej nazwie wyrazu twarzy.

Generowanie może potrwać kilka minut, a w wolnych usługach dłużej. Poczekaj, zamiast zaczynać od nowa. Na niektórych urządzeniach, na przykład w części instalacji na systemie Android, generowanie sprite'ów przez AI i czyszczenie tła są niedostępne. Przycisk jest wtedy nieaktywny, a Marinara pokazuje powód.

### Animowane portrety

W źródle **Expressions (portrait)** opcja **Generate animated portraits** (generowanie animowanych portretów) tworzy krótkie ruchome klipy i zamienia każdy z nich w zapętlonego sprite'a GIF. GIF to plik graficzny, który odtwarza krótką animację. Ta opcja korzysta z połączenia wideo zamiast z połączenia obrazowego. Zobacz [Animowane wyrazy twarzy](../media/animated-expressions.md).

## Czyszczenie tła sprite'ów

Sprite wygląda najlepiej, kiedy widać samą postać. Wygenerowane sprite'y korzystają z natywnej przezroczystości, o ile model ją obsługuje. W przeciwnym razie Marinara usuwa jednolity, dobrany kolor tła z miękką krawędzią i wypłukuje ten kolor z włosów, tkanin oraz innych częściowo przezroczystych pikseli. Starsze sprite'y z białym tłem nadal działają.

Obraz, który już ma przezroczyste tło, nigdy nie jest czyszczony ponownie: ponowne usuwanie tła tylko rozmyłoby już czyste krawędzie. Gdy model rysujący obrazy z przezroczystym tłem mimo to zwróci obraz z jednolitym tłem, Marinara zachowuje go bez zmian i informuje o tym na etapie przeglądania wyników. Kliknij **Zastosuj czyszczenie**, żeby usunąć to tło, albo zachowaj obrazy takie, jakie są.

### Ręczne czyszczenie jednego sprite'a

Otwórz podgląd sprite'a i kliknij przycisk z różdżką, żeby go wyczyścić. Edytor czyszczenia pozwala wymazać tło, domalować fragmenty z powrotem i sprawdzić efekt na tle ciemnym, jasnym oraz w szachownicę. Zmiany da się cofać, przywrócić oryginał i na koniec zatwierdzić.

### Czyszczenie wielu sprite'ów naraz

1. Kliknij **Select** i wybierz sprite'y.
2. Kliknij **Clean backgrounds** (czyszczenie teł).
3. Ustaw suwak **Cleanup strength** (siła czyszczenia) w zakresie od **Soft** (łagodnie) do **Aggressive** (agresywnie), od 0 do 100. Startuje na 35. Wyższa wartość usuwa więcej tła, ale może podgryźć samą postać.
4. Kliknij **Clean N sprites** (Oczyść N sprite'ów; N to liczba zaznaczonych sprite'ów).

Marinara zachowuje kopię bezpieczeństwa. Pojawia się wiersz "Last cleanup has a restore point" z przyciskiem **Undo cleanup** (cofnięcie czyszczenia). Kliknij go, żeby przywrócić każdy zmieniony sprite.

Czyszczenie działa na obrazach PNG, JPG, JPEG, WEBP i AVIF. Nie działa na plikach GIF ani SVG.

Automatyczne czyszczenie najpierw bada obraz. Szybkie wbudowane czyszczenie radzi sobie z płaskim kolorem i dawnymi białymi tłami. Jeśli obramowanie nie jest jednolite, Marinara może sięgnąć po opcjonalny moduł AI do usuwania tła, o ile jest zainstalowany. Przy zatłoczonej scenie albo postaci w kolorach zbliżonych do tła najbezpieczniejszy jest ręczny edytor.

## Zarządzanie sprite'ami

Otwórz sprite'a, żeby zobaczyć jego podgląd i dostępne działania.

- **Frame** (kadrowanie) przycina obraz tak, żeby postać stała tam, gdzie chcesz.
- **Download** (pobranie) zapisuje plik sprite'a.
- **Replace** (zamiana) wgrywa nowy obraz pod tą samą nazwą.
- **Rename** (zmiana nazwy) zmienia etykietę, do 160 znaków, i zachowuje uchwyt pliku oraz adres URL, więc istniejące odwołania do obrazu dalej działają.
- **Folder** (folder) wybiera folder albo **No folder** (bez folderu) bez przeciągania.
- **Delete** (usunięcie) usuwa ten sprite po potwierdzeniu. Aby usunąć wiele sprite'ów, użyj **Select**, a potem **Delete selected** (Usuń zaznaczone).

<a id="folders-and-selection"></a>

### Foldery i zaznaczanie

Kliknij **New folder** (nowy folder), żeby utworzyć zwinięty folder o nazwie **unnamed**. Dwukrotnie kliknij lub dotknij jego nazwy, żeby ją zmienić, a strzałką rozwiń folder. Wyrazy twarzy i sprite'y całej sylwetki mają osobne foldery. Foldery stoją nad sprite'ami luzem i można zmieniać ich kolejność przeciąganiem.

Przeciągaj sprite'y do folderu albo przeciągnij sprite'a z folderu na obszar luzem, żeby go z folderu zdjąć. Na telefonie przytrzymaj kafelek, żeby zacząć przeciąganie. Zwykłe przesunięcie palcem dalej przewija widok. Foldery służą tylko do porządkowania. Nie decydują o tym, które sprite'y są aktywne, i nie ukrywają obrazów przed czatami czy agentami. Jeśli usuniesz folder, jego sprite'y pozostaną poza folderami.

Kliknij **Select**, żeby pokazać pola wyboru i **Select all sprites** (zaznaczenie wszystkich sprite'ów), a potem przeciągnij zaznaczone sprite'y razem albo użyj czyszczenia i usuwania. **Cancel** (anulowanie) kończy tryb zaznaczania. Wyszukiwanie filtruje widoczne sprite'y. Brak wyników wyszukiwania nie oznacza, że biblioteka jest pusta.

### Character sheet

**Character sheet** (arkusz postaci) jest u góry sekcji **Images**, nad sprite'ami. To obraz, który pokazuje modelom obrazów, jak wygląda postać, często z kilku stron. Kliknij **Manage** (zarządzanie), żeby utworzyć, wgrać lub wybrać arkusz.

**Use as reference for illustrations** (użycie jako referencji do ilustracji), pod arkuszem, wysyła go zamiast awatara w obrazach agenta [Illustrator](../media/illustrator-agent.md), w [selfie](../conversation/selfies.md) i w klipach. Agent Illustrator i selfie wysyłają go nawet wtedy, gdy opcja **Send avatar references** (wysyłanie referencji awatarów) jest wyłączona. Klipy stosują się do tego ustawienia. Usługa obrazów musi przyjmować obrazy referencyjne, a niektóre pobierają opłatę za każdy z nich: NovelAI pobiera Anlas.

Gdy generujesz awatar, obraz stroju, naklejki, emoji lub sprite'y, zaznacz **Use the character sheet as a reference**, żeby narysować je na podstawie arkusza. Opis może wtedy zostać pusty. Pole jest od razu zaznaczone, gdy włączono **Use as reference for illustrations**, a pole awatara jest wtedy niezaznaczone. Możesz zaznaczyć oba.

Jeśli pole jest wyszarzone, połączenie nie przyjmuje obrazów referencyjnych. Wybierz inne połączenie albo wpisz opis.

## Eksportowanie sprite'ów

1. Otwórz **Images → Sprites**.
2. Kliknij **Export** (eksport) nad siatką sprite'ów.
3. Wybierz **Expressions only** albo **Full-body only**, żeby wyeksportować bieżącą kategorię, albo **All sprites**, żeby wyeksportować wszystko.

Dostajesz plik zip z plikami sprite'ów i plikiem `catalog.json` z etykietami i folderami. Natywne eksporty postaci i person oraz kopie zapasowe profilu również zachowują te dane.

## Powiązane przewodniki

- [Tworzenie i edycja postaci](creating-and-editing-characters.md)
- [Persony](personas.md)
- [Tryb Roleplay: pierwsze kroki](../roleplay/getting-started.md)
- [Game mode: pierwsze kroki](../game/getting-started.md)
- [Rozmowy audio i wideo w trybie Conversation](../conversation/calls.md)
- [Animowane wyrazy twarzy](../media/animated-expressions.md): zamienianie sprite'ów w zapętlone animowane portrety.
- [Awatary 2D i 3D](../agents/avatars.md#making-an-avatar-from-a-sprite): tworzenie mówiącego awatara 2D ze sprite'ów.
- [Garderoba: stroje i przemiany](wardrobe.md): przypisywanie folderu sprite'ów do stroju.
- [Agenci do pobrania: przegląd pakietów](../agents/built-in-agents.md)

<a id="reference-for-developers-sprite-api-and-links"></a>

## Dla deweloperów: API sprite'ów i linki

Ta sekcja jest dla osób piszących narzędzia lub rozszerzenia. Nie jest potrzebna do korzystania ze sprite'ów.

`GET /api/sprites/:ownerId` zwraca wszystkie sprite'y, w folderach i luzem. `GET /api/sprites/:ownerId/catalog` dokłada foldery i przypisania dla narzędzi, które importują po jednym folderze. Każdy sprite ma stały uchwyt `expression`, edytowalny `label`, `folderId` i adres URL. Do przypisania używaj identyfikatorów folderów. Tablica `folders` to zapisana kolejność, którą edytor pokazuje odwrotnie, żeby nowe foldery były na górze. Kolejność folderów nie ustala priorytetu ani dostępności dla agentów.

Pole wyszukiwania w **Gallery** (galeria) czatu pokazuje zmienione etykiety, ale wstawia konkretne linki `card://sprites/<ownerId>/<filename>`, które działają także po zmianie nazwy. Linki w obrębie czatu, takie jak `card://sprites/facial/joy.png`, mogą też rozwiązać zmienioną etykietę. Istniejąca pasująca nazwa pliku ma pierwszeństwo.

Brakujące lub nieczytelne opcjonalne metadane nie ukrywają nadających się obrazów. Edycje odmawiają przy uszkodzonych metadanych, zamiast je zastępować. Listy tylko do odczytu pomijają niedostępne biblioteki, a ścieżki eksportu i zapisu odmawiają przy podlinkowanych folderach właściciela.
