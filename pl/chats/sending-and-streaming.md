# Wysyłanie wiadomości i streaming

Wpisz wiadomość, wyślij ją i patrz, jak pojawia się odpowiedź. Dołącz pliki, zatrzymaj odpowiedź, ponów ją albo odczytaj błąd, gdy się pojawi.

## Wysyłanie wiadomości

Zanim zaczniesz: czat potrzebuje modelu. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

1. Wpisz wiadomość na pasku wpisywania na dole czatu.
2. Kliknij **Send** (wysłanie) albo naciśnij <kbd>Enter</kbd>, jeśli dla danego trybu czatu włączona jest opcja **Send on Enter** (wysyłanie klawiszem Enter).

Pojawia się twoja wiadomość, a potem napływa odpowiedź. W jednym czacie naraz generuje się tylko jedna odpowiedź. Podczas streamingu odpowiedzi przycisk **Send** zmienia się w przycisk zatrzymania.

Jeśli to nie zadziałało: gdy czat nie ma ustawionego modelu, odpowiedź od razu kończy się błędem z informacją, że nie skonfigurowano żadnego połączenia. Wybierz je w panelu **Chat Settings** (ustawienia czatu) – zobacz [Panel **Chat Settings** – przegląd](chat-settings.md).

<a id="send-on-enter"></a>

### Ustawienie Send on Enter

Znajdziesz je w **Settings → General → Input & Editing** (ustawienia, ogólne, wprowadzanie i edycja). Każdy tryb czatu ma własny przełącznik. Ustawienie zapisuje się na urządzeniu, na którym je zmienisz, więc na telefonie i komputerze może być inne.

| Tryb czatu | Domyślnie | Gdy wyłączone |
| --- | --- | --- |
| Roleplay | Wyłączone | Wiadomość wysyła <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (na komputerze Mac <kbd>Cmd</kbd>+<kbd>Enter</kbd>). |
| Conversations | Włączone | Wiadomość wysyła <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (na komputerze Mac <kbd>Cmd</kbd>+<kbd>Enter</kbd>). |
| Game | Włączone | Wiadomość wysyła <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (na komputerze Mac <kbd>Cmd</kbd>+<kbd>Enter</kbd>). |

W trybie Roleplay opcja jest domyślnie wyłączona, bo wiadomości w tym trybie bywają długie i potrzebują podziału na linie. Asystentka Professor Mari ma własny przełącznik, **Enter sends to Professor Mari** (wysyłanie do Professor Mari klawiszem Enter), w **Settings → General → Search and Professor Mari settings** (ustawienia, ogólne, ustawienia wyszukiwarki i asystentki Professor Mari).

## Załączanie obrazów i plików

1. Dotknij przycisku plusa na pasku wpisywania. Na komputerze menu otwiera się nad przyciskiem, a na telefonie wysuwa się u dołu ekranu.
2. Wybierz **Attach files or photos** (dołącz pliki lub zdjęcia) i wskaż plik. Pojawi się jako mały znacznik nad polem wpisywania.
3. Wyślij wiadomość jak zwykle.

Możesz też wkleić lub upuścić obraz albo plik w polu wiadomości bez otwierania menu.

Marinara przyjmuje obrazy, pliki PDF i zwykłe pliki tekstowe (`.txt`, `.md`, `.markdown`, `.json`, `.jsonl`, `.csv`, `.log`, `.xml`, `.yaml`, `.yml`). Każdy plik może mieć najwyżej 20 MB. Marinara odrzuca większy plik albo nieobsługiwany typ pliku i wyświetla komunikat.

Żeby wygenerować obraz do wysłania, zobacz [Wygeneruj obraz](#generate-a-picture).

Model zobaczy obraz tylko wtedy, gdy obsługuje analizę obrazu. Dla modelu, który pracuje wyłącznie na tekście, włącz **Image captioning** (opisywanie obrazów) w **Chat Settings → Advanced Parameters** (ustawienia czatu, parametry zaawansowane). Domyślnie ta opcja jest wyłączona. Marinara opisuje wtedy słowami każdy obraz, korzystając z wybranego modelu, i wysyła ten opis zamiast obrazu.

<a id="generate-a-picture"></a>

## Wygeneruj obraz

**Generate a picture** (wygeneruj obraz) w sekcji **Attach** (dołączanie) menu plusa tworzy obraz przez twoje połączenie do obrazów i dołącza go do następnej wiadomości. Możesz też wpisać `/photo`. Tekst po komendzie posłuży za opis.

1. W **What it shows** (co przedstawia) opisz obraz. Marinara wysyła twój opis bez zmian do modelu obrazów, razem z profilem stylu i stylem artystycznym czatu.
2. Opcjonalnie: w **Kto jest na zdjęciu** zaznacz postacie, które mają się pojawić, a dla swojej persony wybierz **Me** (ja). Ich wygląd zostanie dodany do opisu.
3. Opcjonalnie: włącz **Write the prompt for me** (napisz za mnie prompt). Model Prompt Model czatu utworzy prompt obrazu z opisu i wyglądu wybranych osób zamiast przekazywać twoje słowa wprost. Czyta tylko te informacje, bez rozmowy. Marinara zapamiętuje to ustawienie dla wszystkich czatów. Jeśli czat nie ma modelu Prompt Model lub model zawiedzie, formularz pokaże powód i obraz nie zostanie wygenerowany.
4. Wybierz **Shape** (kształt): **Square** (kwadratowy), **Wide** (poziomy) lub **Tall** (pionowy). Te trzy kształty korzystają odpowiednio z rozmiarów **Portraits**, **Backgrounds** i **Illustrations** z sekcji **Settings → Images & Video → Canvases** (ustawienia, obrazy i wideo, obszary robocze), dostosowanych tak, żeby zachować wybrany kształt.
5. Wybierz **Generate** (wygeneruj). Utworzenie obrazu może potrwać minutę. Jeśli w **Ustawienia → Obrazy i wideo → Ogólne generowanie** włączysz **Przeglądaj prompty obrazów i wideo**, najpierw zobaczysz prompt i możesz go edytować.
6. W **How it's sent** (jak zostanie wysłany) wybierz, jak model odczyta obraz. Przy **Sent in the chat** (wysłany na czacie) model odczyta, że to ty go wysyłasz. Przy **Reference for the narrator** (referencja dla narratora) potraktuje go jako referencję od ciebie, poza fabułą. Po każdym otwarciu formularza Conversation wybiera **Sent in the chat**, a Roleplay **Reference for the narrator**. Model odczytuje twój opis, żeby dowiedzieć się, co przedstawia obraz.
7. Wybierz **Attach**. Obraz pojawi się jako znacznik nad polem wpisywania, tak jak załączony plik, i zostanie wysłany z następną wiadomością.

Przed dołączeniem **Edit** otwiera obraz w pełnym podglądzie. Możesz wygenerować go ponownie z innym promptem lub, jeśli połączenie to obsługuje, zamalować obszar w celu edycji. **Dołącz** użyje obrazu widocznego w chwili zamknięcia podglądu. **Change description** (zmień opis) wraca do pierwszego kroku.

Po zamknięciu formularza wszystkie niedołączone obrazy są usuwane, także po zmianie czatu lub odświeżeniu strony. Dzięki temu odrzucone próby nie zapełniają galerii czatu. Dołączony obraz pozostaje w galerii.

W modelu obrazów NovelAI prompt zawiera osobny opis każdej wybranej osoby, która ma tagi obrazów. Jeśli włączysz **Write the prompt for me**, Prompt Model napisze także te opisy. Widać je na podglądzie promptu, a Marinara wysyła je razem z zatwierdzonym promptem.

O tym, czy awatary osób trafią do modelu obrazów jako obrazy referencyjne, decyduje ustawienie czatu: w Conversation ustawienie selfie, w Roleplay ustawienie Illustratora, a w Game ustawienie tego trybu. [Arkusz postaci](../characters/sprites.md#character-sheet) z włączoną opcją **Use as reference for illustrations** (użycie jako referencji do ilustracji) jest wysyłany nawet wtedy, gdy to ustawienie jest wyłączone. Jeśli awatary lub arkusze zostały wysłane jako obrazy referencyjne, pod obrazem pojawia się o tym informacja.

Dołączony obraz zachowuje powiązanie z galerią. Kliknij go w wysłanej wiadomości, aby otworzyć podgląd, zobaczyć prompt i skorzystać z **Regenerate** (wygeneruj ponownie). Nowa wersja zastępuje obraz w wiadomości, a usunięcie go z galerii usuwa go z wiadomości.

Conversation używa połączenia do obrazów danego czatu, tak jak selfie. Roleplay używa połączenia do obrazów agenta Illustrator. Gdy nie ma połączenia, Marinara używa domyślnego połączenia do obrazów.

<a id="the-plus-menu"></a>

## Menu przycisku plusa

Oprócz **Attach files or photos** i **Generate a picture** menu plusa pokazuje w osobnych wierszach najczęstsze [komendy slash](slash-commands.md). Nie musisz pamiętać ich nazw.

| Sekcja | Conversation | Roleplay |
| --- | --- | --- |
| **Attach** | **Attach files or photos**, **Generate a picture** | **Attach files or photos**, **Generate a picture** |
| **Fun** (zabawa) | **Selfie**, **Video message**, **Games**, **Roll dice** | **Illustrate**, **Video clip**, **Roll dice**, **Random event**, **HTML panel** |
| **Reference** (odwołania) | **Link with @** | brak |
| **Chat** (czat) | **Status**, **Remind me**, **New scene**, **Messages**, **Peek prompt**, **Help** | **Guide the reply**, **Impersonate**, **Speak as**, **Text a character**, **New scene**, **Messages**, **Peek prompt**, **Help** |

- **Games**, **Random event**, **Peek prompt** i **Help** działają od razu, tak jak po wpisaniu `/games`, `/random`, `/prompt` lub `/help`. Tekst wpisany w polu zostaje na miejscu. **Peek prompt** otwiera [podgląd promptu](peek-prompt.md).
- Pozostałe wiersze komend otwierają formularz w oknie na komputerze lub na panelu wysuwanym od dołu ekranu na telefonie. Formularz pyta o szczegóły i w **Same as typing** (odpowiednik wpisania) pokazuje komendę, którą uruchomi. Główny przycisk uruchamia ją tak, jak po ręcznym wpisaniu. Tekst wpisany w polu zostaje.
  - **Video message** (wiadomość wideo) pyta, kogo pokazać. W **Selfie** wybierz dowolną liczbę postaci z czatu i **Me** dla swojej persony. Pierwsza wybrana osoba wysyła selfie, a na obrazie widać pozostałe osoby. Formularz pyta też, co ma przedstawiać obraz.
  - **Guide the reply** (pokieruj odpowiedzią) pyta, kto odpowiada, lub pozwala wybrać **Anyone** (dowolna osoba). Pyta też, w którą stronę ma pójść fabuła.
  - **Status** pyta o stan, a w czacie z wieloma postaciami również o postać.
  - **Roll dice** (rzuć kośćmi) zaczyna od `1d20` i udostępnia przyciski od d4 do d100. Możesz wpisać dowolne kości, na przykład `2d6+3`.
  - **Remind me** (przypomnij mi) pyta, po jakim czasie przypomnieć (w godzinach i minutach albo przyciskiem takim jak **15 min**) oraz czego ma dotyczyć przypomnienie.
  - **Impersonate** w Roleplay jest podmenu. Zobacz [Podmenu](#submenus-and-more). **Write it as a draft** (napisz szkic) umieszcza odpowiedź w polu wiadomości, aby można ją było najpierw zmienić. **Wyślij** pisze odpowiedź i od razu ją wysyła. W obu przypadkach możesz podać opcjonalną wskazówkę. **Impersonate prompt** (prompt Impersonate) pokazuje instrukcję używaną w tym czacie. Możesz ją zmienić lub przywrócić przez **Reset to default** (przywróć ustawienie domyślne). Zobacz [Kierowane generowanie i Impersonate](guided-and-impersonate.md).
  - **Speak as** (mów jako) w Roleplay pyta, kto mówi, i prosi o wiadomość. Pliki załączone w polu wiadomości trafiają razem z wiadomością tej postaci, tak jak przy `/as`. Zostaw wiadomość pustą i nic nie załączaj, aby ta postać napisała własną odpowiedź.
  - **Text a character** (napisz do postaci) w Roleplay pyta, do kogo piszesz, o treść wiadomości i, przy połączonym czacie Conversation, czy ma trafić do połączonego czatu, czy do czatu prywatnego. Zobacz [Pisanie do postaci z fabuły](connected-chats.md#text-a-character-from-the-story).
  - **New scene** (nowa scena) pyta, co się dzieje. Bez opisu scena kontynuuje dotychczasową rozmowę. Funkcja tworzy scenę Roleplay jako odgałęzienie czatu, tak jak `/scene`.
  - **HTML panel** (panel HTML) w Roleplay pyta, co ma pokazać panel, i daje cztery punkty wyjścia: **Map** (mapa), **Letter** (list), **Notice board** (tablica ogłoszeń) i **Character sheet** (karta postaci). Panel jest wyświetlany jako statyczny obraz bez skryptów, więc nie jest interaktywny.
  - **Messages** (wiadomości) to podmenu z **Hide messages** (ukryj wiadomości), **Unhide messages** (odkryj wiadomości) i **Go to message** (przejdź do wiadomości). Pierwsze dwie komendy proszą o numer jednej wiadomości lub pierwszej i ostatniej w zakresie. Liczenie zaczyna się od pierwszej wiadomości w czacie. W Roleplay obie mogą dotyczyć tylko jednej postaci. **Go to message** prosi o jeden numer i przewija czat do tej wiadomości.
  - W **Illustrate** (zilustruj) podaj, co ma przedstawiać obraz, i opcjonalnie zakres wiadomości, na przykład od 4 do 9. Wybierz dowolną liczbę osób spośród postaci z czatu i **Me** albo pozostaw wybór scenie. Zostaw zakres pusty, aby użyć najnowszych wiadomości.
  - Jeśli czegoś brakuje, na przykład tekstu przypomnienia, formularz informuje o tym obok pola i nie uruchamia komendy.
  - Po zamknięciu formularza dane pozostają w tym czacie do chwili uruchomienia komendy.
  - Gdy odpowiedź jest jeszcze generowana, przycisku formularza nie można użyć, dopóki odpowiedź się nie zakończy.
  - Jeśli dwie postacie mają to samo imię, nie można wybrać żadnej z nich, bo komenda nie potrafi ich odróżnić. To samo dotyczy imienia, które komenda odczyta jako inną osobę, na przykład Me w **Selfie**. **Illustrate** zapisuje osoby w formie listy. Nie można tam wybrać imienia z przecinkiem lub cudzysłowem, ani **Me**, jeśli postać ma imię twojej persony. W **Selfie** postać z przecinkiem lub cudzysłowem w imieniu może wysłać selfie, ale nie może znaleźć się na liście pozostałych osób. Formularz wyjaśnia to i prosi, by wybrać tę postać jako pierwszą. **Illustrate** odrzuca też imiona dłuższe niż 100 znaków.
- **Link with @** (połącz przez @) wpisuje `@` i otwiera listę postaci w czacie, tak samo jak ręczne wpisanie `@`.

<a id="submenus-and-more"></a>

### Podmenu i More

Wiersz ze strzałką, taki jak **Impersonate** lub **Messages**, otwiera opcje w tym samym menu. Menu pozostaje otwarte, a wiersz powrotu na górze pokazuje nazwę podmenu. Naciśnij <kbd>Right arrow</kbd>, aby otworzyć podmenu, albo <kbd>Left arrow</kbd> lub <kbd>Escape</kbd>, aby wrócić. Na głównym poziomie <kbd>Escape</kbd> zamyka menu.

Ostatnia pozycja **More** (więcej) otwiera listę wszystkich komend menu. Każdy wiersz ma pinezkę. Na początku wszystkie wiersze są przypięte do głównego poziomu. Kliknij pinezkę wiersza (**Move … to More**), aby go stamtąd usunąć. Wiersz pozostaje w **More** i można go ponownie przypiąć przez **Keep … in the menu**. Aby zmienić kolejność przypiętych wierszy, przeciągnij je za uchwyty lub ustaw fokus na uchwycie i naciśnij <kbd>Alt</kbd> + <kbd>Up</kbd> lub <kbd>Down</kbd>.

Roleplay i Conversation zachowują własne przypięcia. Są one zapisywane z twoimi ustawieniami, więc na każdym urządzeniu zobaczysz to samo menu.

Wiersz pojawia się tylko wtedy, gdy czat może użyć danej komendy. **Generate a picture**, **Selfie**, **Video message**, **Illustrate** i **Video clip** wymagają agenta Illustrator.

Poruszaj się po menu strzałkami i wybieraj przez <kbd>Enter</kbd>. <kbd>Escape</kbd> zamyka menu. Na telefonie pociągnij arkusz w dół lub dotknij obszaru poza nim, aby go zamknąć.

## Wyświetlanie obrazu z galerii w wiadomości

Załączniki są dla modelu. Łącze do galerii pokazuje obraz tobie, w treści wiadomości. Wiadomości obsługują składnię obrazów Markdown, a Marinara rozwiązuje łącza `card://` do plików galerii:

```text
![a caption](card://characters/<character-id>/gallery/<filename>.png)
```

W trybach Conversation i Roleplay **Gallery** (galeria) czatu może wstawić łącze za ciebie: wpisz coś w jej polu wyszukiwania i kliknij obraz w wynikach. Możesz też wkleić je w wiadomościach, powitaniach i przykładowych dialogach.

Dla własnej galerii postaci użyj przenośnej formy `card://self/gallery/<filename>`. Działa ona także po eksporcie i imporcie postaci. Tworzy ją przycisk **Copy image reference** (kopiowanie odwołania do obrazu) w galerii. Zobacz [Galerie postaci](../characters/galleries.md#reuse-a-gallery-image-in-messages-and-greetings).

## Streaming odpowiedzi

Streaming pokazuje odpowiedź słowo po słowie, a nie całą naraz. Te ustawienia znajdują się w **Settings → General → Responses** (ustawienia, ogólne, odpowiedzi).

| Ustawienie | Domyślnie | Do czego służy |
| --- | --- | --- |
| **Enable streaming** (włączenie streamingu) | Włączone | Pokazuje odpowiedź w trakcie pisania. Po wyłączeniu cała odpowiedź pojawia się, gdy model skończy. |
| **Streaming speed** (szybkość streamingu) | 50 | Suwak od 1 do 100. Niższa wartość to wolniejszy efekt maszyny do pisania. Nie zmienia tempa, w jakim pisze model. |
| **Trim incomplete sentences from the response** (ucinanie niedokończonych zdań w odpowiedzi) | Wyłączone | Usuwa niedokończone ostatnie zdanie przed zapisaniem odpowiedzi. Kompletne odpowiedzi i zakończenia w stylu komendy zostają bez zmian. |

## Wskaźniki pisania i postępu

Zanim pojawi się pierwsze słowo, widać imię postaci i trzy animowane kropki. W czacie grupowym widać imiona wszystkich odpowiadających postaci. Gdy serwer przygotowuje prompt, linia postępu wyświetla kolejno te etykiety. Niektóre kroki uruchamiają się tylko wtedy, gdy czat korzysta z danej funkcji, więc nie wszystkie muszą się pojawić.

- **Preparing context...**
- **Building prompt...**
- **Scanning lorebooks...**
- **Recalling memories...**
- **Running agents...**
- **Retrieving knowledge...**
- **Generating...**

Jeśli postać ma status zajęty albo nieobecny, zamiast kropek pojawia się wskaźnik oczekiwania. Odpowiedź rusza, gdy postać jest dostępna.

Usługa może odrzucić żądanie, jeśli w krótkim czasie było ich zbyt wiele. Marinara czeka wtedy i ponawia próbę, maksymalnie 6 razy. W tym czasie linia obok kropek odlicza sekundy i podaje numer następnej próby, na przykład **Rate limited. Retrying in 12s (3/6)…** (limit żądań, ponowienie za 12 s). Jeśli twoje konto ma limit **Requests per minute** (żądania na minutę), linia może też pokazać **Pacing requests. Continuing in 4s…** (rozkładanie żądań w czasie, wznowienie za 4 s). Odpowiedź można zatrzymać także podczas czekania.

## Podgląd myślenia modelu

Niektóre modele zwracają ukryty zapis rozumowania, nazywany "myśleniem". Gdy odpowiedź go ma, na wiadomości pojawia się ikona mózgu **View model thoughts** (podgląd myśli modelu). Kliknij ją, żeby przeczytać rozumowanie.

Działa to tylko wtedy, gdy model zwraca rozumowanie. Niektóre modele opakowują je w zwykłe znaczniki tekstowe. Dla takich modeli ustaw **Thinking Tags** (znaczniki myślenia) w ustawieniach generowania, żeby Marinara umiała oddzielić rozumowanie od odpowiedzi. Zobacz [Parametry generowania](../prompts/generation-parameters.md).

## Zatrzymywanie odpowiedzi

Kliknij przycisk zatrzymania – w czasie streamingu odpowiedzi jest nim przycisk **Send**. Tekst, który zdążył napłynąć, zwykle zostaje. Celowe zatrzymanie nigdy nie wyświetla błędu.

<a id="retry-without-retyping"></a>

## Ponawianie bez przepisywania

Jeśli ostatnia wiadomość jest twoja, a odpowiedź AI nie nadeszła, zostaw pole wpisywania puste i kliknij **Send** (albo naciśnij <kbd>Enter</kbd>). Marinara uruchamia nową odpowiedź i nie dubluje wiadomości. W trybie Conversation przycisk pokazuje wtedy okrągłą strzałkę. Jeśli w polu jest szkic, **Send** wysyła zamiast tego szkic.

W trybie Roleplay **Send** przy pustym polu uruchamia zupełnie nową odpowiedź także już po odpowiedzi AI. Nie dopisuje niczego do poprzedniej odpowiedzi. Aby przedłużyć poprzednią odpowiedź, użyj `/continue`. Zobacz [Działania na wiadomości](messages.md).

## Kiedy pojawia się błąd generowania

Nieudana odpowiedź wyświetla u góry ekranu powiadomienie (krótki wyskakujący komunikat) na około 15 sekund. Jego treść można skopiować. Niektóre błędy Marinara zamienia na wskazówkę, co zrobić dalej:

| Przyczyna | Co mówi powiadomienie |
| --- | --- |
| Model odrzuca parametr, którego nie obsługuje | Otwórz **Chat Settings → Advanced Parameters** i wyłącz **Send** dla tego parametru. |
| Model wymaga parametru, który jest wyłączony | Włącz z powrotem **Send** w tym samym miejscu. |
| Odpowiedź wróciła pusta | Wyślij wiadomość jeszcze raz. |
| Odpowiedź już się generuje | Zaczekaj albo zatrzymaj ją przyciskiem zatrzymania. |
| Nie skonfigurowano połączenia | Skonfiguruj połączenie dla czatu. |

Jeśli błąd się powtarza, zobacz [Rozwiązywanie problemów](../TROUBLESHOOTING.md).

## Wolne łącza i karty na telefonie

Długa odpowiedź może chwilę potrwać. Możesz ją zatrzymać w każdej chwili. Na telefonie przeglądarka może wstrzymać kartę z czatem, gdy przełączysz się gdzie indziej. Jeśli odpowiedź była w trakcie streamingu, Marinara pokazuje **Finishing in background...** (kończenie w tle), a potem sprawdza, czy odpowiedź zakończyła się na serwerze. Jeśli się nie pojawiła, odśwież czat za chwilę. Jeśli odpowiedź nie powiodła się pod twoją nieobecność, komunikat o błędzie podaje przyczynę.

## Powiązane przewodniki

- [Działania na wiadomościach: edycja, usuwanie, swipe, ponowne generowanie](messages.md): co możesz zrobić z wiadomością po jej wysłaniu.
- [Komendy slash](slash-commands.md): wszystkie komendy uruchamiane przez menu plusa i inne.
- [Galerie postaci i person](../characters/galleries.md): obrazy, które możesz wyświetlać w wiadomościach.
- [Rozwiązywanie problemów z aplikacją Marinara Engine](../TROUBLESHOOTING.md): rozwiązania powracających błędów.
