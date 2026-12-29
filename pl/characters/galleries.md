# Galerie postaci i person

Sekcja **Gallery** (galeria) w sekcji **Images** (obrazy) edytorów postaci i persony przechowuje obrazy i wideo przypisane do postaci albo persony, więc zostają one nawet po usunięciu czatów. Używaj jej do arkuszy referencyjnych, wariantów strojów i zaimportowanych paczek obrazów. Można też tworzyć nowe obrazy za pomocą AI i oznaczać obrazy z galerii jako własne emoji albo naklejki.

## Gdzie znaleźć galerię

Każda postać i każda persona ma własną galerię. Otwórz postać w edytorze postaci albo personę w edytorze persony, otwórz sekcję **Images**, a potem kliknij **Gallery** u góry sekcji. Galeria postaci nosi tytuł **Character Gallery**, a galeria persony – **Persona Gallery**. Obie działają tak samo.

Galeria ma dwie podzakładki:

- **Images** (obrazy) zawiera obrazy wgrane albo utworzone przez AI.
- **Videos** (wideo) zawiera wgrane pliki wideo, a także wideo ze scen i nagrania z rozmów wideo powiązane z tą postacią.

Sekcja **Galeria** w panelu **Ustawienia czatu** to inna funkcja. Zawiera ilustracje scen i wygenerowane załączniki z tego jednego czatu. Tymczasowe grafiki scen trzymaj tam, a te, które chcesz zachować na dłużej – tutaj. Zobacz [Sekcja galerii](../media/scene-backgrounds.md#the-gallery-section).

### Dodawanie obrazów

1. Otwórz **Images → Gallery** i wybierz **Images**.
2. Przeciągnij pliki obrazów na pole **Upload Character Images** albo kliknij je, żeby wybrać pliki. W personie to pole nosi nazwę **Upload Persona Images**.
3. Poczekaj na koniec wgrywania. Nowe obrazy pojawiają się w siatce.

Kliknij obraz, żeby zobaczyć go w powiększeniu. Każdy kafelek ma przycisk pobierania i przycisk usuwania.

### Dodawanie wideo

1. Otwórz **Images → Gallery** i wybierz **Videos**.
2. Przeciągnij pliki wideo na pole **Upload Character Videos** albo kliknij je, żeby wybrać pliki. W personie to pole nosi nazwę **Upload Persona Videos**.
3. Poczekaj na koniec wgrywania.

Obsługiwane formaty to MP4, WebM i MOV. Najnowsze wideo są na początku listy. To, które wideo ze scen i klipy pojawiają się u której postaci, opisuje sekcja [Które wideo są wymieniane](#which-videos-are-listed).

## Tworzenie obrazów za pomocą AI

Przycisk **Wygeneruj z AI** w galerii tworzy nowe obrazy dla tej postaci lub persony za pomocą połączenia do generowania obrazów. W polu **Typ** wybierz, co chcesz utworzyć:

| Typ                                 | Co otrzymasz                                                                                                                |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Arkusz postaci**                  | Arkusz referencyjny zapisywany tak samo jak w sekcji **Arkusz postaci**.                                                    |
| **Tło**                             | Szeroki obraz miejsca, którego punktem wyjścia jest scenariusz karty. Jest zapisywany w galerii i oznaczany jako tło czatu. |
| **Sticker sheet** (arkusz naklejek) | Jeden obraz z kilkoma naklejkami, dzielony na osobne obrazy z jedną naklejką na każdym.                                     |
| **Emoji sheet** (arkusz emoji)      | To samo, ale w postaci małych emoji z twarzami.                                                                             |

Zanim zaczniesz: dodaj połączenie do generowania obrazów.

1. Otwórz **Obrazy → Galeria** i kliknij **Wygeneruj z AI**.
2. Wybierz **Typ** i zmień prompt, jeśli chcesz uzyskać inny wygląd lub miejsce.
3. Dla arkusza naklejek lub emoji wpisz nazwy w polu **Stickers to draw** (naklejki do narysowania) lub **Emoji to draw** (emoji do narysowania), oddzielając je przecinkami. Na jednym arkuszu mieści się ich do 16.
4. Naklejki i emoji można rysować na podstawie awatara albo [arkusza postaci](sprites.md#character-sheet): zaznacz pole wyboru przy tym, którego chcesz użyć.
5. Kliknij **Generuj**.
6. Kliknij **Save as Background** (zapisanie jako tło), **Save Stickers** (zapisanie naklejek), **Save Emoji** (zapisanie emoji) albo **Zapisz jako arkusz postaci**.

### Poprawianie podziału arkusza

Po wygenerowaniu arkusza naklejek lub emoji każda naklejka jest rozpoznawana po obrysie, jej zielone tło jest usuwane, a ona pojawia się jako osobny kafelek z nazwą. W przypadku modelu, który rysuje obrazy z przezroczystym tłem (zobacz [Przezroczyste tła](../media/image-providers.md#transparent-backgrounds)), żądanie dotyczy zamiast tego arkusza z przezroczystym tłem, a zielone tło jest tylko rozwiązaniem zastępczym. Jeśli zwrócony arkusz ma przezroczyste tło, jego krawędzie pozostają takie, jak je narysowano. Zapisane naklejki mają najwyżej 512 na 512 pikseli, a emoji najwyżej 256 na 256. Każdy element jest oznaczany swoją nazwą.

- Kliknij kafelek, żeby go zachować lub pominąć. Pominięte kafelki nie są zapisywane.
- Zmień nazwę pod kafelkiem, żeby nadać mu inną nazwę.
- Kliknij **Recut with a box** (ponowne wycięcie prostokątem) na kafelku, żeby umieścić prostokąt na całym arkuszu. Przeciągnij prostokąt, pociągnij jego narożniki lub narysuj nowy wokół naklejki, a potem kliknij **Use this box** (użycie tego prostokąta).
- Kliknij **Add a sticker** (dodanie naklejki) lub **Add an emoji** (dodanie emoji), żeby wyciąć pominięty element.
- Kliknij **Cut again** (ponowny podział), żeby rozpocząć podział od nowa i cofnąć własne prostokąty.

### Samodzielne pisanie całego promptu

Prompt wysyłany do modelu obrazów powstaje na podstawie pól w oknie. Żeby zmienić go w całości, na przykład poprosić o naklejki z rzeczami, które postać lubi, a nie tylko z samą postacią, kliknij **Edit full prompt** (edycja całego promptu). Prompt jest wysyłany dokładnie w takiej postaci, w jakiej go wpiszesz. Zmiany w pozostałych polach są uwzględniane dopiero po kliknięciu **Rebuild** (ponowne zbudowanie promptu), co zastępuje też twoje poprawki. Kliknij przycisk zamknięcia obok **Rebuild**, żeby wrócić do promptu tworzonego z pól.

## Oznaczanie obrazu z galerii jako własne emoji lub naklejka

<a id="manage-a-tagged-image"></a>

Każdy obraz z galerii może stać się własnym emoji (małym obrazkiem w linii tekstu, zapisywanym jako `:name:`) lub naklejką (większym obrazkiem w osobnym bloku, zapisywanym jako `sticker:name:`) do czatów w trybie Conversation Mode. Kliknij mały przycisk oznaczania w lewym górnym rogu obrazu (podpowiedź **Oznacz jako emoji lub naklejkę**), a potem **Utwórz emoji** albo **Utwórz naklejkę**. Pełne instrukcje, zasady nadawania nazw i limity rozmiaru opisuje sekcja [Oznaczanie obrazu z galerii jako emoji lub naklejki](../conversation/emoji-stickers-gifs.md#tag-a-gallery-image-as-an-emoji-or-sticker).

Emoji lub naklejka oznaczona w galerii działa tylko dla tej jednej postaci lub persony, w czatach w trybie Conversation Mode z jej udziałem.

<a id="describe-pictures"></a>

## Opisz obrazy

Każdy obraz w galerii może mieć krótki opis tego, co przedstawia. Czaty w trybie Conversation używają opisów oznaczonych emoji i naklejek, aby wybrać, które z nich oferować (zobacz [Opisz emoji i naklejki](../conversation/emoji-stickers-gifs.md#describe-emojis-and-stickers)). Opis zapisuje się razem z obrazem i jest dołączany do eksportu **Marinara Native**.

- Aby napisać opis, kliknij przycisk oznaczania w lewym górnym rogu obrazu i wybierz **Add description** (dodanie opisu) albo **Edit description** (edycja opisu), aby go zmienić.
- Aby opisy napisała AI, kliknij **Select images** (Zaznacz obrazy), wybierz obrazy, a potem kliknij **Describe with AI** (opisanie za pomocą AI). Model **Image reading** (odczytywanie obrazów) ogląda każdy z nich i pisze krótki opis. Jeśli niektóre już go mają, wybierz opisanie tylko tych bez opisu albo ponowne opisanie wszystkich.

Zanim zaczniesz: opisy AI wymagają modelu, który potrafi odczytywać obrazy. Marinara używa modelu **Image reading**, jeśli ustawisz go w zakładce **Jobs** (zadania) panelu **Connections** (Połączenia), a w przeciwnym razie używa modelu agentów. Jednocześnie wysyłanych jest do 8 obrazów, więc opisanie większej liczby zajmuje chwilę.

Galeria samego czatu ma tę samą opcję **Describe with AI** w trybie zaznaczania.

<a id="reuse-a-gallery-image-in-messages-and-greetings"></a>

## Ponowne używanie obrazu z galerii w wiadomościach i powitaniach

Każdy obraz z galerii postaci może się pojawić w treści czatu: w powitaniu, przykładowej wiadomości albo wiadomości wysyłanej przez postać. Najedź na obraz z galerii i kliknij **Copy image reference** (kopiowanie odwołania do obrazu, ikona łącza). Kopiuje to fragment Markdown, który można wkleić wszędzie tam, gdzie mówi postać:

```text
![sunset selfie](card://self/gallery/k3m2xq7.png)
```

`self` oznacza postać, która wypowiada daną wiadomość. Przy wyświetlaniu wiadomości Marinara zastępuje `self` tą postacią i wczytuje obraz z jej galerii.

Gdzie to działa:

- Pola **First Message**, **Alternate Greetings** i **Example Dialogue** na karcie postaci. Podgląd Markdown pola pokazuje obraz już podczas edycji.
- Każda wiadomość wysyłana przez postać, w trybie Roleplay i Conversation.
- Czaty grupowe. W odpowiedzi wielu rozmówców `self` jest rozwiązywane osobno dla każdego z nich. Jeśli galeria rozmówcy nie ma pliku, Marinara sprawdza pozostałe postacie z czatu w kolejności czatu. Jeśli dwie postacie mają plik o tej samej nazwie, wygrywa obraz samego rozmówcy.

Gdzie to nie działa:

- **Twoje własne wiadomości**. Nie mają mówiącej postaci, więc odwołanie `self` wyświetla się jako uszkodzony obraz. Aby samodzielnie wysłać obraz postaci, wpisz coś w polu wyszukiwania w **Gallery** (galeria) czatu i kliknij obraz. Zostanie zapisany pełny format `card://characters/<id>/...`.
- **Wiadomości systemowe**. Nie wyświetlają obrazów Markdown, więc odwołanie pojawia się jako tekst.
- **Galerie person**. Twoje wiadomości nie mają rozmówcy, więc użyj formatu persony `card://personas/<id>/gallery/<file>`.

Pełne łącze zawiera wewnętrzny identyfikator postaci, a identyfikatory powstają od nowa przy imporcie postaci, więc pełne łącza psują się u każdego, komu udostępnisz postać. Format `self` nie zawiera identyfikatora. Działa również po eksporcie i imporcie w formacie **Marinara Native**, bo eksport zawiera obrazy galerii wraz z ich nazwami plików. Eksporty **Compatible PNG Card** i **Compatible JSON** nie zawierają galerii, więc po takim udostępnieniu żadne odwołanie do galerii nie zadziała. Te dwa formaty eksportu zastępują też zapisane lokalnie obrazy z powitań ich oryginalnymi łączami internetowymi. Gdy postać używa obrazów z galerii, użyj formatu **Marinara Native**.

<a id="save-web-images-from-greetings"></a>

### Zapisywanie obrazów z sieci w powitaniach

Wiele kart pokazuje w powitaniach obrazy z innych stron internetowych, a takie łącza mogą przestać działać. Gdy pola **First Message** lub **Alternate Greetings** pokazują obrazy z sieci, sekcja **Greetings & dialogue** (powitania i dialogi) ma przycisk **Save images locally** (zapisanie obrazów lokalnie).

1. Otwórz sekcję **Greetings & dialogue**.
2. Kliknij **Save images locally**. Marinara pobiera obrazy do galerii i zamienia każde łącze na odwołanie `card://self/gallery/...`.
3. Kliknij **Save** (zapis), żeby zachować nowe łącza.

Nic nie jest pobierane, dopóki nie klikniesz przycisku. Zapisywane są tylko obrazy PNG, JPEG, GIF i WebP o rozmiarze do 10 MB i do 40 megapikseli. Łącza do twojego komputera lub sieci domowej są odrzucane. Obraz, którego nie da się zapisać, zachowuje łącze internetowe, a powiadomienie wyjaśnia przyczynę.

**Restore web links** (przywrócenie łączy internetowych) wstawia z powrotem do powitań oryginalne łącza. Zapisane kopie zostają w galerii, dopóki ich nie usuniesz. Obrazy z lorebooków nie są objęte tą funkcją.

<a id="which-videos-are-listed"></a>

## Które wideo są wymieniane

Podzakładka **Videos** wymienia wideo ze scen wygenerowane w czatach z tą postacią oraz nagrania z rozmów wideo. To, w których galeriach pojawia się dane wideo, zależy od jego pochodzenia:

- Wiadomość wideo z trybu Conversation jest wymieniana u postaci, które pokazuje: u postaci, która ją wysłała, i u każdego, kogo wymienia z imienia. Wystarczy samo imię, jeśli zapisano je wielką literą i nikt inny na czacie nie ma takiego samego imienia. Gdy tekst prosi o zdjęcie grupowe albo grupowe selfie, uwzględniany jest każdy uczestnik czatu. Imiona w cudzysłowie się nie liczą.
- Galeria twojej persony wymienia klip tylko wtedy, gdy wymienia on twoją personę.
- Starsze wideo oraz wideo z czatów w trybach Roleplay i Game Mode są wymieniane u każdej postaci i u persony z ich czatu.

## Powiązane przewodniki

- [Tworzenie i edycja postaci](creating-and-editing-characters.md)
- [Persony](personas.md)
- [Własne emoji, naklejki i GIF-y](../conversation/emoji-stickers-gifs.md)
- [Tła scen i galeria](../media/scene-backgrounds.md)
