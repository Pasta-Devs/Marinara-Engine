# Game mode: sesje i zapisy gry

Game mode dzieli przygodę na ponumerowane sesje, jak wieczory gry przy stole. Z tego przewodnika dowiesz się, jak zakończyć i rozpocząć sesję, czytać dawne sesje, udostępnić konfigurację, ręcznie poprawić zapisane dane i wrócić do wcześniejszego momentu.

Pierwsza sesja to **Session 1**. Zakończenie jej i rozpoczęcie kolejnej tworzy **Session 2**, i tak dalej. Po zakończeniu sesji Game Master (GM, mistrz gry – AI, która prowadzi twoją grę) pisze podsumowanie, do którego można później wrócić.

## Zapisywanie i kontynuowanie gry

Nie ma przycisku zapisu. Gra zapisuje się sama w trakcie rozgrywki.

1. Żeby na razie przerwać, zamknij kartę przeglądarki albo aplikację.
2. Żeby kontynuować, otwórz ten sam czat gry. Wracasz do miejsca, w którym gra została przerwana.
3. Żeby zamknąć rozdział, zakończ sesję (zobacz [Kończenie sesji](#end-a-session)).

Powrót do wcześniejszego momentu opisuje sekcja [Jak gra zapisuje postępy](#how-your-game-saves).

<a id="opening-session"></a>

## Otwieranie Session

W **Session** (sesja) kończy się sesje, zaczyna nowe i czyta historię.

1. Otwórz czat w trybie Game mode.
2. Kliknij lub dotknij przycisk **Session** (ikona pióra) blisko prawego górnego rogu czatu. Możesz przeciągnąć go w inne miejsce (zobacz [Okna narzędzi i ich przyciski](../chats/windows-and-layouts.md#control-windows-and-their-buttons)).
3. **Session** otwiera się w oknie na komputerze albo w panelu na całą szerokość ekranu na telefonie. Pierwszy wiersz pokazuje numer bieżącej sesji i jej status.
4. Do wyboru są dwie zakładki: **Session history** (historia sesji) i **Journal** (dziennik). Do sterowania sesjami zostań w zakładce **Session history**.

Jeśli okno zostało przeniesione przyciskiem **Put back in Chat settings**, otwórz zamiast niego sekcję **Session** w Chat settings.

<a id="end-a-session"></a>

## Kończenie sesji

Zakończ sesję, kiedy chcesz zamknąć rozdział i pozwolić GM go podsumować.

1. Otwórz **Session** i zostań w zakładce **Session history**.
2. Znajdź na górze bieżącą sesję, opisaną jako **Session N (current)**.
3. W tym wierszu kliknij przycisk **Zakończ sesję** – małą kwadratową ikonę. Wiersz ma kilka małych przycisków z ikonami, więc najedź na nie kursorem, żeby przeczytać ich podpowiedzi. Okno o tytule **Zakończ sesję** prosi o potwierdzenie.
4. Opcjonalnie wpisz notatkę w polu **What do you want to happen in the next session (optional)?** (do 5000 znaków). Zostaw je puste, żeby GM zdecydował.
5. Kliknij **Zakończ sesję** w oknie. Kliknij **Cancel**, żeby się wycofać.

Gdy GM pisze podsumowanie, tytuł okna zmienia się na **Kończenie sesji**. Zaczekaj na tym ekranie, aż praca się skończy. Sesja zostaje wtedy oznaczona jako zamknięta i pojawia się w historii.

Jeśli to nie zadziałało, sprawdź, czy model GM jest osiągalny. Podsumowanie to zapytanie do modelu i może się nie udać jak każde inne. Spróbuj ponownie i zobacz [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md).

## Rozpoczynanie nowej sesji

Gdy sesja jest już zamknięta, ten sam przycisk w jej wierszu zmienia się w **New session** (nowa sesja).

1. Otwórz **Session** i przejdź do zakładki **Session history**.
2. W wierszu bieżącej sesji kliknij **New session** (ikona odtwarzania).

GM wznawia opowieść od ostatniego podsumowania i od notatki, jeśli została wpisana przy kończeniu sesji.

## Czytanie dawnych sesji

Zakładka **Session history** wymienia zamknięte sesje, od najnowszej. Zanim któraś się skończy, widnieje tam napis **No completed sessions yet**. W każdym wierszu widać numer sesji, datę i liczbę zapisanych odkryć. Kliknij wiersz, żeby go rozwinąć. Mogą się w nim pojawić takie pola:

| Pole | Co zawiera |
| --- | --- |
| **Summary** | Co się wydarzyło. |
| **Resume point** | Od czego ma zacząć kolejna sesja. |
| **Party dynamics** | Jak układały się relacje między członkami drużyny. |
| **Key discoveries** | Ważne fakty, zwroty akcji i odkrycia. |
| **Character moments** | Wyjątkowe momenty. |
| **Little details to recall** | Drobne nawyki, obietnice albo szczegóły. |
| **NPC updates** | Zmiany dotyczące postaci NPC (postaci niezależnych, którymi kieruje GM). |
| **Next session request** | Notatka zostawiona przy kończeniu sesji. |
| **Stats snapshot**, **Party status** | Zapisane liczby i stan drużyny. |

### Odtwarzanie sesji

Odtwarzanie służy tylko do odczytu. Nie odpytuje GM, nie tworzy wiadomości, nie zmienia ekwipunku ani statystyk, nie aktualizuje dziennika i nie przywraca punktu kontrolnego.

1. Rozwiń zamkniętą sesję.
2. Kliknij **Replay session** (odtworzenie sesji).
3. Przyciskami **Next** i **Next turn** przeklikaj oryginalną narrację i dialogi.
4. Przy wyborze aktywna jest tylko opcja wybrana w pierwotnej rozgrywce. Kliknij ją, żeby iść dalej zapisaną ścieżką.
5. Na koniec kliknij przycisk zamykania na górze albo **Return to current session**.

Sesje sprzed wprowadzenia odtwarzania nadal da się odtworzyć z zapisanego tekstu, efektów, wyborów i zasobów. W starszej turze może zabraknąć efektu scenicznego, którego wtedy nie zapisywano.

### Edytowanie dawnej sesji

Popraw notatki zamkniętej sesji, żeby kolejne sesje pamiętały je właściwie.

1. Rozwiń sesję.
2. Kliknij **Edit details** (edycja szczegółów).
3. Zmień dowolne pole, a potem kliknij **Save details**. Kliknij **Cancel**, żeby odrzucić zmiany.

Na rozwiniętej sesji są jeszcze dwa przyciski:

- **Regenerate** ponownie uruchamia generowanie zakończenia sesji przez AI. Nadpisuje podsumowanie i wszystkie pozostałe pola, więc zmiany wprowadzone przyciskiem **Edit details** przepadają.
- **Update plot arcs** prosi AI o zaktualizowanie ukrytych planów fabularnych GM na podstawie wydarzeń tej sesji. Te plany to **Story arc**, **Plot twists** i **Party arcs** w widoku **Show spoilers** (pokazanie spoilerów).

Przycisk **Regenerate lorebook** pojawia się tylko przy ostatniej zamkniętej sesji i tylko wtedy, gdy funkcja Lorebook Keeper jest włączona. Lorebook to zbiór faktów o świecie, które AI może przywołać.

## Udostępnianie konfiguracji, z której powstała gra

Game mode przechowuje migawkę konfiguracji użytej przy tworzeniu każdej nowej kampanii. Najpierw zagraj, a potem udostępnij zestawienie, jeśli dobrze się sprawdza.

1. Otwórz kampanię i otwórz **Session**.
2. W zakładce **Session history** rozwiń sekcję **Initial game setup** (początkowa konfiguracja gry).
3. Przejrzyj zapisaną przygodę, obsadę, model, prompt (tekst, który Marinara wysyła do AI), parametry generowania oraz ustawienia wizualne, storyboardu i narzędzi świata.
4. Kliknij **Copy setup** (kopiowanie konfiguracji), żeby skopiować tekst, albo **Download setup** (pobranie konfiguracji), żeby zapisać plik tekstowy.

> **Ostrzeżenie:** Tekst zawiera twoje długie preferencje gracza i własne instrukcje dla GM. Pobrany plik zawiera też wytyczne kategorii treści i granice treści gry. Przeczytaj go przed publikacją. Dane logowania, adresy serwerów, klucze API i lokalne identyfikatory bazy danych nigdy się w nim nie znajdują.

Karty postaci, persony, lorebooki, modele i konta są wymienione z nazwy, ale nie są dołączane, więc druga osoba potrzebuje własnych odpowiedników. Kampanie utworzone przed wprowadzeniem migawek nie odzyskają ustawień, których nigdy nie zapisano, dlatego sekcja **Initial game setup** pojawia się tylko wtedy, gdy istnieje wiarygodna migawka.

## Ukryte notatki GM

**Show spoilers** (ikona oka w wierszu bieżącej sesji) odsłania prywatne notatki GM dotyczące bieżącej sesji. Ich lektura może zepsuć niespodzianki fabularne.

1. Otwórz **Session** i przejdź do zakładki **Session history**.
2. W wierszu bieżącej sesji kliknij **Show spoilers** (ikona oka).

Widok może pokazywać **World overview**, **Story arc**, **Plot twists**, **Party arcs** oraz zapisane **Maps**, **NPCs** i **Character cards**. Kliknij ten sam przycisk, teraz opisany jako **Hide spoilers**, żeby je ukryć.

Żeby zmienić te notatki, kliknij **Edit spoilers**, zmień tekst i kliknij **Save spoilers**. Część pól ma postać JSON, czyli ustrukturyzowanego formatu tekstowego. Edytuj je tylko wtedy, gdy znasz ten format, bo błędny JSON się nie zapisze.

<a id="editing-game-data-by-hand"></a>

## Ręczna edycja danych gry

Gdy GM coś pomyli, na przykład reputację postaci NPC albo zadanie, które wciąż pozostaje otwarte, możesz samodzielnie poprawić zapisane dane.

1. Otwórz **Game controls** (Kontrolki gry) i wybierz **Edit game data** (edycja danych gry). Na telefonie **Game controls** jest w menu **Chat tools** (narzędzia czatu) z trzema kropkami.
2. Otwiera się okno **Game data** (dane gry). Widnieje w nim ostrzeżenie: "Hand edits can break a game. Every change is checked before it saves, and names can't change here."
3. Wybierz sekcję z listy (na telefonie z rzędu kafelków). Pole wyszukiwania znajduje wartość we wszystkich sekcjach naraz.
4. Zmień wartości w widoku **Fields** (pola) albo przełącz się na **JSON**, żeby zobaczyć surowe dane.
5. Kliknij **Review changes** (przegląd zmian), żeby zobaczyć, co dokładnie się zmieni, a potem kliknij **Save changes** (zapisanie zmian).

> **Ostrzeżenie:** Ręczne zmiany mogą uszkodzić grę. Przed każdym zapisem Marinara próbuje utworzyć punkt kontrolny oznaczony jako **Before a state editor save** (przed zapisem w State editor; zobacz [Jak gra zapisuje postępy](#how-your-game-saves)). Wczytaj go, żeby cofnąć nieudaną zmianę. Nowa gra bez zapisanej pierwszej tury nie może jeszcze mieć punktu kontrolnego.

Jeśli to nie zadziałało, edytor podaje powód i zachowuje twoją kopię roboczą, żeby można było ją poprawić. Jeśli gra zmieniła te same dane w trakcie twojej edycji, zapis zostaje odrzucony, żeby nie cofnąć zmiany wprowadzonej przez grę. **Reload** (ponowne wczytanie) pokazuje wersję gry i odrzuca twoje kopie robocze.

Zmienić możesz takie sekcje: **Party cards** (karty drużyny), **Party sheet** (arkusz drużyny), **NPCs** (postacie NPC), **Journal**, **Player notes** (notatki gracza), **Inventory** (ekwipunek), **Story** (opowieść), **Session summaries** (podsumowania sesji) i **HUD widgets** (widgety paska HUD). Sekcja pojawia się tylko wtedy, gdy gra ma takie dane, więc w grze bez arkusza drużyny nie ma sekcji **Party sheet**. Sekcje takie jak **Maps & position** (mapy i pozycja), **Time, weather & morale** (czas, pogoda i morale), **Combat** (walka) i **Settings** (ustawienia) mają oznaczenie **Read-only** (tylko do odczytu). Możesz je czytać i przeszukiwać, ale zmieniać je może tylko gra. Preferencje promptów, obrazów, muzyki i kości zmienia się w panelu **Chat settings** (ustawienia czatu).

Zasady, których pilnuje sprawdzanie:

- Nazw nie da się zmienić, bo karty, postacie NPC, drużyna i torby odnajdują się nawzajem po nazwie. Nie można tu też dodawać ani usuwać członków drużyny.
- Reputacja postaci NPC mieści się w zakresie od -100 do 100.
- W sekcji **Inventory** możesz zmienić liczbę sztuk przedmiotu, jego przydomek i to, kto go niesie, a także to, czy jest noszony, zestrojony albo włączony. Usuń stos z danych, żeby usunąć go z ekwipunku, albo dodaj stos bez id, żeby dodać przedmiot.
- W sekcji **Session summaries** zmienić można tylko tekst sesji.

Okno działa jak State editor w trybie Roleplay. Zobacz [State editor](../roleplay/hud-and-trackers.md#the-state-editor).

<a id="how-your-game-saves"></a>

## Jak gra zapisuje postępy

Game mode zapisuje postępy automatycznie. Świat, drużyna, mapa, ekwipunek, czas w grze i podsumowania sesji są przechowywane na bieżąco, w trakcie gry, bez przycisku zapisu.

Marinara odnotowuje też automatyczne punkty kontrolne: na początku sesji, na jej końcu oraz w chwili rozpoczęcia i zakończenia walki. Zachowuje pięć najnowszych punktów każdego rodzaju i usuwa starsze. Edytor Game data też próbuje utworzyć punkt kontrolny przed każdym zapisem.

Aby wrócić:

1. Otwórz **Game controls → Checkpoints** (Kontrolki gry, punkty kontrolne). Są wymienione od najnowszego.
2. Kliknij **Load** (wczytanie) przy wybranym momencie.

**Load** cofa grę do tamtej chwili. Tracker, mapa, opowieść, karty i arkusze drużyny, postacie NPC, dziennik, twoje notatki, ekwipunek, podsumowania sesji, plany fabularne GM, widgety paska HUD, czas, pogoda i morale – wszystko to wraca do ówczesnego stanu. Komunikat systemowy oznacza miejsce, w którym grę cofnięto. Twoje ustawienia zostają bez zmian. **Delete** (usunięcie) usuwa punkt kontrolny na dobre.

Aby cofnąć tylko jedną nieudaną turę, użyj **Retry turn** (ponowienie tury) w **Game controls** albo swipe'em przejdź do innego wariantu odpowiedzi.

Aby mieć własną kopię danych, zobacz [Kopia zapasowa i przywracanie danych aplikacji Marinara](../data/backup-and-restore.md).

## Powiązane przewodniki

- [Game mode: pierwsze kroki](getting-started.md)
- [Kopia zapasowa i przywracanie danych aplikacji Marinara](../data/backup-and-restore.md)
