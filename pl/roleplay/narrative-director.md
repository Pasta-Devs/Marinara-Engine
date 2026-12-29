# Narrative Director i Secret plot

Narrative Director to agent (pomocnik, który działa obok odpowiedzi) sterujący fabułą czatu Roleplay. **Push story** (popchnięcie fabuły) popycha jedną odpowiedź, gdy scena utknęła w miejscu. **Secret plot** (sekretna fabuła) prowadzi ukryty, długofalowy wątek, który kształtuje wiele odpowiedzi. Agent działa wyłącznie w trybie Roleplay. Ogólne zasady działania agentów opisuje przewodnik [Agenci: pomocnicy AI w czatach](../agents/agents-overview.md).

## Dodaj agenta Narrative Director do czatu

Zanim zaczniesz: zainstaluj agenta **Narrative Director** z sekcji **Agents → Agent organizer** (Agenci → Agent organizer).

1. Otwórz **Chat settings** (ustawienia czatu) przyciskiem z suwakami w czacie i przejdź do **Agents** (agenci).
2. Włącz **Enable agents** (włączenie agentów), a potem dodaj agenta **Narrative Director**.

Nad polem wiadomości pojawia się teraz przycisk **Push story**, a w sekcji **Agents** – karta **Narrative Director**. Agent nic nie robi, dopóki nie użyjesz **Push story** albo nie włączysz **Secret plot**.

## Popchnij fabułę do przodu

**Push story** działa jednorazowo. Wpływa tylko na następną odpowiedź, a potem sam się wyłącza. Najpierw dodaj agenta Narrative Director do czatu (opis wyżej).

1. Kliknij **Push story** nad polem wiadomości. Menu pyta, jak popchnąć fabułę:
   - **Naturally** (naturalnie): popycha istniejącą fabułę do przodu. AI rozwija wątki, które już są w historii.
   - **Randomly** (losowo): dorzuca do sceny wiarygodną niespodziankę.
2. Wybierz jedną z opcji. Pojawia się komunikat "The next time a character responds, they will push the story forward naturally!" (albo "randomly!"). Przycisk ma teraz napis **Push story: Naturally** albo **Push story: Randomly**.
3. Wyślij kolejną wiadomość albo wygeneruj nową odpowiedź. AI pisze tę jedną odpowiedź z uwzględnieniem popchnięcia fabuły.
4. Po tej odpowiedzi **Push story** wyłącza się sam.

Tryb wybierasz z tego menu za każdym razem. Nie ma trybu domyślnego ani ustawienia trybu w **Chat settings**.

Aby anulować przed wysłaniem, kliknij ponownie przycisk **Push story**. Pojawia się komunikat "Push story disarmed."

Jeśli to nie zadziałało: **Push story** nie reaguje w trakcie generowania odpowiedzi. Poczekaj, aż odpowiedź się skończy, i dopiero wtedy go kliknij.

## Włącz funkcję Secret plot

**Tajny wątek** to ukryty, długofalowy wątek fabularny. AI przechowuje sekretny plan dalszego rozwoju historii. Marinara dodaje plan do promptu (tekstu, który Marinara wysyła do AI), ale ukrywa go przed tobą, dopóki go nie odsłonisz. Funkcja **Tajny wątek** jest domyślnie wyłączona. W przeciwieństwie do **Push story** działa przez wiele odpowiedzi i aktualizuje swój plan w stałych odstępach.

1. Otwórz **Chat settings → Agents** i znajdź kartę **Narrative Director**.
2. Włącz przełącznik **Secret plot**. Jego etykieta brzmi "Maintain a hidden long-term arc for this roleplay."
3. Jeśli chcesz, ustaw **Run interval** (odstęp między uruchomieniami). To liczba wiadomości (twoich i AI), które mijają między kolejnymi aktualizacjami wątku. Domyślna wartość to 8. Można wpisać dowolną liczbę całkowitą od 1 do 100. Im mniejsza liczba, tym częściej plan jest aktualizowany.

## Odsłoń i edytuj ukryty wątek

Panel **Secret plot** znajduje się pod polem **Run interval**.

1. Kliknij **Secret plot** (tajny wątek), żeby otworzyć panel, a potem **Reveal spoilers** (odsłonięcie spoilerów). Jeśli AI nie napisała jeszcze wątku, przycisk nosi nazwę **Reveal empty arc** (odsłonięcie pustego wątku). Przy ukrytym wątku panel pokazuje napis "Spoilers hidden". Kliknij **Hide spoilers** (ukrycie spoilerów), żeby znowu go ukryć.
2. Edytuj wybrane pola:
   - **Arc description** (opis wątku): cała ukryta linia fabularna.
   - **Protagonist arc** (wątek protagonisty): dokąd zmierza twoja postać.
   - **Character arc** (wątek postaci): dokąd zmierza jedna wybrana postać.
   - **Completed** (ukończony): włącz tę opcję po zakończeniu wątku.
3. Zapisz zmiany przyciskiem zapisu.

Żeby wyrzucić bieżący wątek i kazać AI napisać nowy, kliknij **Regenerate** (ponowne generowanie). Okno zatytułowane "Regenerate secret plot" prosi o potwierdzenie. Wybierz **Regenerate**, żeby zastąpić wątek, albo **Keep current arc** (zachowanie bieżącego wątku), żeby zrezygnować.

Wątek jest zapisany razem z agentem **Narrative Director**. Wyczyszczenie wyników agentów w czacie go nie kasuje. Znika dopiero wtedy, gdy usuniesz agenta z czatu, a wcześniej ostrzega o tym komunikat.

## Zmień prompt funkcji Secret plot

**Prompt tajnego wątku** zawiera instrukcje, według których agent Narrative Director pisze i aktualizuje wątek. Wbudowany prompt przedstawia każdy wątek jako zagadkę do odkrycia. Pasuje to do opowieści przygodowych i intryg, ale może nie pasować do historii skupionej na postaciach.

1. Otwórz panel **Agents** i edytuj agenta **Narrative Director**.
2. W sekcji **Secret plot** kliknij **Copy default to edit** (skopiowanie domyślnego tekstu do edycji).
3. Zmień tekst, a potem zapisz agenta.

Kliknij **Reset to default** (przywrócenie domyślnego), żeby wrócić do wbudowanego promptu, a potem zapisz agenta.

> **Uwaga:** Nie usuwaj ostatniej części promptu. Opisuje ona format odpowiedzi, a bez niej Marinara nie odczyta wątku.

Prompt jest zapisywany w agencie, więc dotyczy każdego czatu, który korzysta z tego agenta Narrative Director.

## Powiązane przewodniki

- [Agenci do pobrania: przegląd pakietów](../agents/built-in-agents.md)
- [Tryb Roleplay: pierwsze kroki](getting-started.md)
- [Sterowane generowanie i Impersonate](../chats/guided-and-impersonate.md)
