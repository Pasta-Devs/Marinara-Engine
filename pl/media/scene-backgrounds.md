# Tła scen i galeria

Tła scen generowane przez AI to obrazy tła, które aplikacja Marinara Engine tworzy z poziomu sekcji **Gallery** (galeria) dla bieżącej sceny. Utwórz takie tło, gdy w czacie brakuje obrazu nowego miejsca. Galeria pozwala też narysować od nowa lub sprawdzić dowolny obraz czatu. Bibliotekę wgranych obrazów wybieranych ręcznie opisuje przewodnik [Tła czatu](../appearance/chat-backgrounds.md). Agenta, który dobiera tło w każdej turze, opisuje przewodnik [Tła w trybie Roleplay](../roleplay/backgrounds.md).

## Gdzie działają tła scen

Tła scen działają w trybie Roleplay i w trybie Game mode. W trybie Conversation nie są dostępne, dlatego jego galeria nie ma przycisku **Background**.

Zanim zaczniesz: potrzebny jest model obrazów. Jeśli jeszcze go nie masz, najpierw go skonfiguruj. Zobacz [Dostawcy generowania obrazów i konfiguracja](image-providers.md).

<a id="generating-and-applying-a-background-from-the-gallery"></a>

## Generowanie i ustawianie tła z poziomu sekcji Gallery

**Gallery** zbiera obrazy i wideo z danego czatu. Jest sekcją w **Chat settings** (ustawienia czatu). Na komputerze możesz otworzyć ją w osobnym oknie (zobacz [Otwieranie sekcji we własnym oknie](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window)). Jej przycisk **Background** (tło) tworzy grafikę tła dla bieżącej sceny.

W trybie Roleplay przycisk **Background** pojawia się od razu po zainstalowaniu agenta **Illustrator**. Nie trzeba dodawać tego agenta do czatu ani włączać agentów. Podobnie jak przycisk **Illustrate** (zilustruj), przycisk **Background** uruchamia agenta Illustrator jeden raz i nie włącza automatycznych uruchomień.

Jak wygenerować tło:

1. Otwórz sekcję **Gallery** w **Chat settings**.
2. Kliknij przycisk **Background**.
3. Na czas tworzenia obrazu napis na przycisku zmienia się na **Generating...**.
4. Komunikat o stanie brzmi: "Illustrator is generating a background image for this scene."
5. Po zakończeniu nowy obraz trafia do twojej biblioteki teł i od razu zostaje ustawiony w bieżącej scenie.

Tło powstaje na podstawie bieżącej sceny. W grze liczą się też gatunek, świat, lokalizacja, pogoda i pora dnia. Wygenerowane tła mają rozmiar obszaru roboczego **Backgrounds**, domyślnie 1280 na 720 pikseli. Rozmiar da się zmienić w sekcji **Settings** (ustawienia), dalej **Images & video** (obrazy i wideo), dalej **Canvases** (obszary robocze).

Jeśli się nie udało: gdy Marinara nie znajdzie modelu obrazów, którego mogłaby użyć, ten krok kończy się w trybie Roleplay takim komunikatem:

```
No image model is set for Illustrator or as the Images default in the Connections sidebar.
```

Marinara używa najpierw własnego **Image model** (model obrazów) czatu, potem modelu agenta **Illustrator**, a na końcu zadania **Images**. Aby to naprawić, ustaw zadanie **Images** (obrazy) na zakładce **Jobs** (zadania) panelu **Connections** (Połączenia) albo przypisz agentowi **Illustrator** jego własny model obrazów. Gra nie korzysta tu z zadania **Images**: włącz **Game Illustrator** i wybierz jego **Image model** w **Chat settings** gry.

<a id="the-gallery-section"></a>

## Sekcja Gallery

Sekcja **Gallery** ma dwie zakładki: **Images** i **Videos**. Każda z nich pokazuje liczbę elementów, które zawiera. Zakładka **Videos** zawiera wideo ze scen w czatach Roleplay i Game oraz wiadomości wideo w czatach Conversation.

Ta galeria czatu różni się od galerii na karcie postaci lub persony, która trwale przechowuje grafiki razem z kartą. Zobacz [Galerie postaci i person](../characters/galleries.md).

Na górze sekcji przyciski akcji pojawiają się tylko wtedy, gdy dana funkcja dotyczy tego czatu:

- **Illustrate**: uruchamia agenta Illustrator i tworzy pojedynczy obraz sceny. Zobacz [Agent Illustrator](illustrator-agent.md).
- **Selfie**: generuje selfie postaci w trybie Conversation.
- **Background**: generuje i ustawia tło sceny, tak jak opisano wyżej.
- **Video**: tworzy wideo ze sceny na podstawie najnowszej ilustracji. W trybie Conversation zamiast tego wysyła wiadomość wideo od postaci; zobacz [Wiadomości wideo](../conversation/selfies.md#video-messages).
- **Create storyboard**: generuje klatki kluczowe dla ostatniej tury w trybie Game mode albo dla zakończonego odcinka w trybie Roleplay, gdy storyboard jest aktywny.
- **View storyboard**: otwiera najnowszy storyboard z trybu Game mode.

Pod przyciskami znajduje się pole wyszukiwania obrazów czatu, postaci, persony i sprite'ów. Kliknij wynik, żeby dodać go do wiadomości. W zakładce **Images** (obrazy) znajduje się pole **Upload images** (wgrywanie obrazów). Przeciągnij na nie obrazy, żeby dodać własne zdjęcia do sekcji **Gallery** tego czatu.

### Akcje dla pojedynczego obrazu

Najedź kursorem na obraz w zakładce **Images** – albo dotknij go na telefonie – żeby zobaczyć jego akcje:

- Otwarcie obrazu w pełnym rozmiarze (**Open gallery image**).
- **Pin to chat**: przypina obraz do czatu jako pływający obrazek. Przeciągnij go, żeby go przesunąć, a uchwytem w rogu zmień jego rozmiar. Przypięty obrazek zachowuje swoje położenie i rozmiar po ponownym wczytaniu strony w tej przeglądarce. Przycisk kłódki obok przycisku zamykania blokuje przesuwanie obrazka i zmianę jego rozmiaru, dopóki go nie odblokujesz.
- **Download image**: zapisuje obraz na urządzeniu.
- **Animate illustration**: zamienia ten obraz w wideo ze sceny.
- **Copy prompt**: kopiuje zapisany prompt obrazu, czyli tekst wysłany do AI. Jeśli obraz nie ma zapisanego promptu, przycisk jest nieaktywny i pokazuje **No prompt saved**.
- **Delete gallery image**: usuwa obraz po potwierdzeniu.

<a id="regenerating-an-image"></a>

### Ponowne generowanie obrazu

Wygenerowany obraz da się utworzyć jeszcze raz bez ponownego generowania odpowiedzi, do której należy. Działa to w przypadku obrazów z galerii czatu, które mają zapisany prompt, na przykład ilustracji, selfie i klatek storyboardu.

1. Otwórz obraz w pełnym rozmiarze – z galerii albo z wiadomości, w której się znajduje.
2. Kliknij **Regenerate image** (ponowne wygenerowanie obrazu, przycisk z okrągłą strzałką w prawym górnym rogu obrazu).
3. Zmień, co chcesz, w polach pod obrazem: **Prompt**, **Negative prompt** (prompt negatywny), osobne pole dla każdej postaci w sekcji **Character prompts** (prompty postaci), jeśli obraz je miał, oraz model obrazów.
4. Kliknij **Generate image** (wygenerowanie obrazu) albo **Cancel** (anuluj), żeby zostawić obraz bez zmian.

Nowy obraz staje się wybraną wersją w wiadomości. Wcześniejsze wyniki pozostają razem w jednym kafelku galerii z licznikiem wersji. Każda wersja zachowuje zapisany prompt, prompt negatywny i pozostałe zapisane szczegóły generowania. Obrazy referencyjne są wysyłane jeszcze raz na podstawie aktualnych awatarów postaci, a po nich obrazy z wpisów lorebooka, z którymi obraz narysowano za pierwszym razem. Usługi Stability AI, Arli AI, SD Web UI i Draw Things nie dostają obrazów z wpisów. Niektóre starsze obrazy nie zapisały promptu negatywnego ani promptów postaci; edytor informuje o tym w takim przypadku.

### Wersje obrazów

Otwórz obraz ze stosu, żeby wybrać wersję. W galerii strzałki w lewo i w prawo, odpowiadające im klawisze oraz poziome przesunięcia palcem przełączają między kafelkami. Obraz otwarty z wiadomości w czacie pozostaje w obrębie swojego stosu. Przyciski w górę i w dół, odpowiadające im klawisze oraz pionowe przesunięcia palcem po obrazie przełączają między wersjami w bieżącym stosie. Przed przełączaniem zmniejsz powiększenie. Przewijanie promptu nie zmienia wersji.

Kliknij obraz, nagłówek promptu albo przycisk zwijania, żeby klawisze strzałek w górę i w dół przełączały wersje. Kliknij tekst promptu albo przycisk kopiowania, żeby te klawisze służyły zamiast tego do przewijania. Przyciski wersji pozostają widoczne także podczas ponownego generowania lub edycji. Przed zmianą wersji zastosuj albo wyczyść namalowaną maskę; podczas generowania przyciski są nieaktywne.

Wybrana wersja jest zapisywana i pokazywana w czacie, także po ponownym wczytaniu. Ponowne generowanie lub edycja starszej wersji dodaje nowy wynik do tego samego stosu i zachowuje również późniejsze wersje. Gałąź czatu ma własny wybór wersji.

Gdy opcja **Save generated images to character galleries** (zapisywanie wygenerowanych obrazów w galeriach postaci) jest włączona, ponowne generowanie i edycja zachowują galerie postaci i person, do których trafił oryginalny obraz. W tych galeriach wersje też są grupowane. Każda galeria zapisuje własną wybraną wersję, więc przeglądanie jej nie zmienia obrazu wybranego w czacie. Wpisy galerii współdzielą zapisane pliki obrazów i nie tworzą dodatkowych kopii. Otwarcie galerii przywraca też brakujące wersje ze starszych stosów czatu, jeśli pierwotny wpis galerii nadal wskazuje czat źródłowy. Wersje usunięte z już pogrupowanej galerii pozostają usunięte.

W galerii czatu użyj przycisku **Usuń obraz z galerii** na kafelku albo przycisku usuwania w przeglądarce obrazów, żeby wybrać, co usunąć:

- **Usuń tę wersję** usuwa wyświetlaną wersję. Jeśli była wybrana, pojawi się najnowsza z pozostałych wersji.
- **Usuń pozostałe wersje** zachowuje wyświetlaną wersję i usuwa pozostałe.
- **Usuń cały stos** usuwa wszystkie wersje i ich załączniki graficzne z czatu.

Te opcje trwale usuwają zapisane wersje. Przycisk **Anuluj** zachowuje je wszystkie.

## Sprawdzanie promptu przed wysłaniem

Prompt da się sprawdzić i poprawić, zanim Marinara wyśle żądanie tła do usługi generowania obrazów.

1. Otwórz **Settings**, dalej **Images & video**, dalej **Overall generations**.
2. Włącz opcję **Review image and video prompts**.

Przy włączonej opcji przed każdym żądaniem otwiera się okno **Review image prompt**. Tekst pomocy brzmi: "Edit the prompt below before Marinara sends the image request to your provider."

W tym oknie da się:

- Poprawić treść promptu i prompt negatywny.
- Zobaczyć rodzaj i rozmiar obrazu oraz licznik znaków aktualizowany na bieżąco.
- Kliknąć przycisk **Cancel**, żeby przerwać, albo **Generate**, żeby wysłać.

Jeśli któreś pole promptu jest puste, przycisk **Generate** pozostaje nieaktywny, a na ekranie widać uwagę: "Every image request needs a prompt." Wpisany tekst trafia dalej dokładnie w takiej postaci.

## Zarządzanie zapisanymi tłami

Każde wygenerowane tło sceny trafia do biblioteki teł. Do tej samej biblioteki da się dodać własne obrazy. Wgrywane tła obsługują pliki JPG, PNG, GIF, WebP i AVIF o rozmiarze do 20 MB każdy.

Samodzielnie dodane tła da się tagować, przemianować i usuwać. Tagi zapisują się małymi literami i mogą zawierać litery, cyfry, spacje, łączniki oraz podkreślenia, maksymalnie 40 znaków każdy. Wbudowane tła z zasobów gier są widoczne obok własnych, ale nie da się ich przemianować, otagować ani usunąć.

Biblioteką zarządza się w ustawieniach wyglądu – tam też ustawisz tło dla pojedynczego czatu lub tło domyślne. Pełny opis biblioteki, okna wyboru i opcji **Background blur** znajdziesz w przewodniku [Tła czatu](../appearance/chat-backgrounds.md).

## Pokrewne przewodniki

- [Tła czatu](../appearance/chat-backgrounds.md): biblioteka wgranych obrazów, z której wybierasz ręcznie.
- [Tła w trybie Roleplay](../roleplay/backgrounds.md): agent, który sam dobiera tło w każdej turze.
- [Agent Illustrator](illustrator-agent.md): ilustracje scen w trybie Roleplay i w trybie Game mode.
- [Dostawcy generowania obrazów i konfiguracja](image-providers.md): konfiguracja modelu obrazów.
- [Generowanie wideo sceny](scene-video.md): zamiana obrazu z galerii w wideo.
