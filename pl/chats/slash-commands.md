# Lista komend slash

Komenda slash to skrót wpisywany w polu wiadomości, zaczynający się od `/`, dzięki któremu coś dzieje się szybko. Część komend od razu zmienia ekran. Inne proszą model o napisanie tekstu.

## Jak działają komendy slash

1. Wpisz komendę w polu wiadomości na dole czatu.
2. Kliknij **Send** (wyślij) albo naciśnij <kbd>Enter</kbd>, jeśli dla twojego trybu czatu włączona jest opcja **Send on Enter** (wysyłanie klawiszem Enter). Zobacz [Wysyłanie wiadomości i streaming](sending-and-streaming.md#send-on-enter).

Jeśli komendy nie da się wykonać, na przykład z powodu literówki w imieniu, Marinara podaje przyczynę i przywraca w polu wpisany tekst razem z załączonymi plikami. Popraw go i wyślij jeszcze raz.

Zaraz po wpisaniu `/` nad polem pojawia się menu pasujących komend. Każdy wiersz pokazuje format komendy i krótki opis. Kliknij wiersz, aby wstawić komendę do pola, dopisz resztę tekstu i wyślij. Wiersz pozostaje widoczny, gdy wpiszesz spację po nazwie komendy, więc nadal możesz odczytać jej format. Pierwsze naciśnięcie <kbd>Enter</kbd> tylko zamyka wtedy menu. Tekst zastępczy pola też przypomina o komendach: **Write your response, / for commands** w trybie Roleplay i "Message @Alice, / for commands" w trybie Conversation. Menu przycisku plusa obok pola pokazuje najczęstsze komendy, a większość z nich otwiera formularz, który wpisuje komendę za ciebie. Zobacz [Menu przycisku plusa](sending-and-streaming.md#the-plus-menu). W obu trybach są to między innymi `/hide`, `/unhide`, `/goto`, `/scene` i `/prompt`. W Roleplay dochodzą `/as`, `/dm`, `/html` i komendy `/impersonate`.

W tabelach format każdej komendy podano w jej wierszu. Zastąp etykiety w nawiasach kwadratowych, takie jak `[name]` lub `[range]`, własnymi wartościami i nie wpisuj samych nawiasów. Argumenty oznaczone `(optional)` można pominąć. Znak `|` rozdziela alternatywy. Wiele komend ma krótsze aliasy, na przykład `/cont` zamiast `/continue`. Aby zobaczyć wszystkie komendy w aplikacji, wpisz:

```text
/help
```

Część komend działa w przeglądarce i nic nie kosztuje. Inne proszą model o napisanie tekstu, co korzysta z twojego konta i może zużywać tokeny (jednostki, które usługi liczą i rozliczają).

Komendy slash działają w polach wiadomości trybów Conversation i Roleplay. W trybie Game działa tylko samo `/illustrate` (lub `/ill`) bez zakresu i promptu, i to tylko wtedy, gdy ilustracje Game są skonfigurowane z kontem do generowania obrazów. Wszystko inne, co zaczyna się od ukośnika, zostaje wysłane jako zwykły tekst. W trybach Roleplay i Conversation komendy `/photo`, `/illustrate`, `/selfie` i `/video` wymagają agenta Illustrator i pojawiają się tylko wtedy, gdy jest zainstalowany.

Kilka komend korzysta z numerów wiadomości. Marinara liczy od pierwszej wiadomości w czacie jako numeru 1. Z tych numerów korzystają `/goto`, `/hide` i `/unhide`. Opcja **Show message numbers** (pokazywanie numerów wiadomości) je wyświetla. Zobacz [Działania na wiadomości](messages.md#message-display-toggles).

## Komendy czatu i wiadomości

Te komendy działają w trybach Conversation i Roleplay.

| Komenda | Co robi |
| --- | --- |
| `/help` | Wypisuje wszystkie komendy slash. |
| `/send` | Wysyła wiadomość w imieniu twojej persony, nie prosząc o odpowiedź. Makra zostają wypełnione, tak jak przy **Send**. Format: `/send [message]`. |
| `/continue` | Dopisuje tekst do ostatniej odpowiedzi AI, bez nowej wiadomości. Także `/cont`. Opcja **Settings → General → Responses → Add a new line before /continue text** (ustawienia, ogólne, odpowiedzi, nowa linia przed tekstem z /continue) decyduje o tym, czy tekst zaczyna się po pustej linii, czy w miejscu przerwania. |
| `/goto` | Przewija czat do wiadomości o podanym numerze. Także `/jump`, `/scroll`. Format: `/goto [number]`. |
| `/hide` | Ukrywa wiadomości przed modelem w kolejnych turach. Format: `/hide [range] [name (optional)]`. |
| `/unhide` | Znowu wysyła ukryte wiadomości do modelu. Format: `/unhide [range] [name (optional)]`. |
| `/sys` | Dodaje wiadomość systemową. Widać ją w czacie i steruje modelem, ale nie wypowiada jej żadna postać. Także `/system`. Format: `/sys [message]`. |
| `/prompt` | Otwiera podgląd promptu dla tego czatu bez wysyłania wiadomości. Wpisanie `{{prompt}}` działa tak samo. Zobacz [Peek prompt](peek-prompt.md). |
| `/macros` | Wypisuje makra promptu, takie jak `{{user}}` i `{{char}}`. Także `/macro`. |
| `/photo` | Otwiera **Generate a picture** (wygeneruj obraz), aby utworzyć obraz i dołączyć go do następnej wiadomości. Tekst po komendzie staje się opisem obrazu. Wymaga agenta Illustrator. Zobacz [Wygeneruj obraz](sending-and-streaming.md#generate-a-picture). Format: `/photo [what it shows (optional)]`. |
| `/remind` | Ustawia minutnik, a potem wysyła w czacie przypomnienie. Także `/reminder`, `/timer`. Format: `/remind [time] [message]`. |

Przykłady:

```text
/goto 27
/hide 3-8
/remind 30m check the oven
```

Komendy `/hide` i `/unhide` przyjmują jeden numer, zakres albo ich połączenie: `/hide 5`, `/hide 3-8`, `/hide 2-5,9,12`. Ukryte wiadomości zostają w czacie, ale model ich nie czyta.

W trybie Roleplay dopisz imię postaci po zakresie, aby ukryć wiadomości tylko przed tą postacią albo to cofnąć. To, co mogą zobaczyć pozostałe postacie, się nie zmienia.

```text
/hide 3-8 Maukie
/hide 2-5,9 "Powers That Be"
/unhide 3-8 Maukie
```

Bez imienia `/unhide` przywraca tylko wiadomości ukryte przed wszystkimi. Z imieniem pomija te wiadomości.

Imiona zawierające spacje ujmij w cudzysłów. Starsze formy z imieniem na początku, takie jak `/hide Maukie 3-8`, nadal działają. Jeśli imię pasuje do kilku postaci, podaj je w całości. Imiona złożone z cyfr ujmij w cudzysłów, aby odróżnić je od numerów wiadomości, na przykład `/hide 1 "123"`. Aby zobaczyć, przed kim wiadomość jest ukryta, otwórz na niej wybór awatarów **Hide from AI** (ukrycie przed AI) w grupowym czacie Roleplay.

Komenda `/remind` przyjmuje czas z jednostką `h` (godziny), `m` (minuty) lub `s` (sekundy), a potem treść. Przypomnienie jest przechowywane tylko w sesji przeglądarki, więc zostaw kartę otwartą, aż się pojawi.

## Komendy fabuły i roleplayu

| Komenda | Co robi |
| --- | --- |
| `/guided` | Kieruje następną odpowiedzią. Także `/narrator`, `/narrate`, `/nar`. Format: `/guided [direction]`. |
| `/as` | Wysyła wiadomość w imieniu postaci albo prosi tę postać o odpowiedź. Pliki załączone w polu wiadomości trafiają razem z wiadomością postaci. Także `/respond`. Format: `/as [name] [message (optional)]`. |
| `/dm` | Tylko Roleplay. Pisze do postaci z fabuły: w połączonym czacie Conversation albo, z `private`, w czacie prywatnym z nią. Z `group` wiadomość trafia do wszystkich w połączonym czacie Conversation, bez wybierania postaci. Postać odpowiada tam; Roleplay nie odpowiada. Także `/text`. Zobacz [Pisanie do postaci z fabuły](connected-chats.md#text-a-character-from-the-story). Formaty: `/dm [name] [message]`, `/dm private [name] [message]`, `/dm group [message]` (bez nazwy). |
| `/emote` | Wypisuje wyrazy twarzy sprite'ów albo przełącza wyraz twarzy. Także `/emotion`, `/sprite`. Format: `/emote [expression]`. |
| `/roll` | Rzuca kośćmi i wysyła wynik. Także `/r`, `/dice`. Format: `/roll [dice (optional)]`. |
| `/random` | Prosi model o dodanie niespodziewanego wydarzenia. Także `/rand`, `/event`. |
| `/scene` | Zaczyna scenę Roleplay, która odgałęzia się od czatu. Działa w trybach Conversation i Roleplay. Także `/rp`. Format: `/scene [description (optional)]`. |
| `/illustrate` | Tylko Roleplay. Generuje obraz do galerii. Wymaga agenta Illustrator. Także `/ill`. Format: `/illustrate [range=N-M] [characters="Name, Name"] [template=name] [prompt]`. |
| `/html` | Tylko Roleplay. Tworzy jeden artefakt ze świata opowieści, na przykład `a spellbook page`, na końcu najnowszej odpowiedzi. Format: `/html [what you want]`. |
| `/video` | Tylko Roleplay. Tworzy krótki klip z najnowszej odpowiedzi lub na podstawie twojego opisu i umieszcza go pod tą odpowiedzią. Korzysta z ustawienia **First frame** (pierwsza klatka) agenta Illustrator. Wymaga agenta Illustrator. Format: `/video [description]`. |
| `/impersonate` | Pisze odpowiedź jako twoja persona. Publikuje ją albo wpisuje szkic do pola wiadomości, jeśli **Result goes to** (cel wyniku) w ustawieniach czatu ma wartość **Message draft** (szkic wiadomości). Także `/imp`. Format: `/impersonate [direction (optional)]`. |
| `/impersonate_draft` | Wpisuje odpowiedź persony do pola wiadomości, aby poprawić ją przed wysłaniem. Niczego nie publikuje. Także `/impd`, `/imp_draft`. Format: `/impersonate_draft [direction (optional)]`. |
| `/impersonate_post` | Od razu pisze i publikuje odpowiedź persony, niezależnie od ustawienia **Result goes to**. Także `/impp`, `/imp_post`. Format: `/impersonate_post [direction (optional)]`. |
| `/impersonate_prompt` | Ustawia instrukcję, z której `/impersonate` korzysta w tym czacie. Także `/imp_prompt`. Format: `/impersonate_prompt [prompt or reset]`. |

Większość z nich sprawdza się najlepiej w trybie Roleplay. Komendy `/impersonate` nie są dostępne w trybie Conversation.

### Kierowanie odpowiedzią

```text
/guided make him confess he is lying
/guided respond as "Powers That Be" describe the approaching storm
```

Zamiast `respond as` działają też `reply as` i `respond for`. Zobacz [Sterowane generowanie i Impersonate](guided-and-impersonate.md).

### Wysyłanie wiadomości w imieniu postaci

Pomiń wiadomość, a model napisze kolejną odpowiedź tej postaci. Pliki załączone w polu wiadomości są publikowane razem z wiadomością postaci, tak jakby ta postać je wysłała. Przy samych plikach, bez wiadomości, pliki zostają opublikowane same. Jeśli wybierzesz wiadomość, na którą chcesz odpowiedzieć, wiadomość postaci odpowie na nią.

```text
/as Dottore "The experiment begins."
/as Dottore
```

### Rzut kośćmi

Komenda `/roll 2d6` rzuca dwiema sześciościennymi kośćmi. Można dodać modyfikator, jak w `/roll 1d20+5`. Samo `/roll` bez niczego dalej rzuca `1d20`. Aby zachować tylko część kości, dopisz `kh` (zachowaj najwyższe) albo `kl` (zachowaj najniższe) i liczbę: `/roll 4d6kh3` sumuje trzy najwyższe wyniki, a `/roll 2d20kl1` zachowuje niższy z dwóch. `dl` i `dh` zamiast tego odrzucają najniższe lub najwyższe wyniki, jak w `/roll 4d6dl1`. Kości, które nie wliczają się do sumy, nadal są widoczne, ale przyciemnione.

### Przełączanie sprite'a

Sprite to obrazek postaci pokazujący wyraz twarzy. Wpisz samo `/emote`, aby zobaczyć dostępne wyrazy twarzy, albo podaj nazwę jednego z nich:

```text
/emote joy
/emote "Powers That Be" joy
```

Z imieniem, ale bez wyrazu twarzy, komenda wypisuje wyrazy twarzy tej postaci. Wymaga czatu Roleplay z wgranymi sprite'ami. Zobacz [Sprite'y postaci](../characters/sprites.md).

<a id="illustrate-and-make-artifacts"></a>

### Ilustracje i artefakty

Komenda `/illustrate range=12` ilustruje wiadomość 12. `/illustrate range=12-18` wysyła do agenta Illustrator wiadomości od 12 do 18. Używaj tych samych numerów wiadomości co w `/goto`, w kolejności rosnącej, maksymalnie 200 wiadomości. Ukryte wiadomości są pomijane. Obraz zostaje dołączony do ostatniej widocznej wiadomości w zakresie. Wcześniejsze wiadomości pozostają dostępne przy włączonej funkcji Advanced memory. Bez `range=` komenda działa na bieżącej scenie. Bez `template=` wpisany przez ciebie prompt jest używany dosłownie.

`template=` rysuje jeden obraz w innym stylu z listy **Prompt mode** (tryb promptu) agenta Illustrator. Czat zachowuje własne ustawienie **Prompt mode**. Wpisz nazwę stylu tak, jak pokazuje ją lista, przy czym wielkość liter nie ma znaczenia. Spacje, `-` i `_` są traktowane jednakowo, a nazwę ze spacjami ujmij w cudzysłów. `template=default` oznacza styl **Illustration**.

```text
/illustrate template=comic-page
/illustrate range=17 template="Comic Page" Aster holds the gate open and looks back
```

Przy `template=` wpisany tekst (do 2 000 znaków) mówi modelowi piszącemu prompt, co pokazać, a styl nadal pochodzi z trybu. **Attach card appearance** (dołączenie wyglądu z karty) i **Send avatar references** (wysyłanie awatarów jako referencji) działają tak samo jak przy przycisku **Illustrate** (zilustruj) w galerii. Umieść `range=` i `template=` przed swoim tekstem, w dowolnej kolejności. Gdy nazwa nie pasuje do żadnego stylu, komenda wypisuje te, których możesz użyć. Jeśli dwa style mają tę samą nazwę, wpisz identyfikator, który komunikat pokazuje w nawiasie.

W `characters=` podaj osoby na obrazie, rozdzielając je przecinkami. Użyj nazwy znanej w czacie albo samego imienia, a dla swojej persony wpisz `me`. Jeśli postać ma imię twojej persony, komenda odrzuci `me`. Wpisz imię postaci albo pomiń tę pozycję. Model piszący prompt otrzyma tylko wygląd i obrazy referencyjne wskazanych osób, a w NovelAI także ich opisy postaci. Bez `characters=` o doborze postaci decyduje scena. Jeśli podasz tekst z `characters=`, do 2 000 znaków trafi do modelu piszącego prompt jako wskazówka, zamiast zostać użyte dosłownie. Możesz podać najwyżej 12 imion.

```text
/illustrate characters="Raven, Beast Boy"
/illustrate range=12-18 characters="Raven, me" The two of them on the rooftop
```

`/html a terminal readout` nie wymaga agenta i działa niezależnie od tego, czy opcja **HTML artifacts** (artefakty HTML) jest włączona. Narrator może poprosić o to samo znacznikiem `[html: prompt="..."]`, gdy opcja **HTML artifacts** jest włączona w **Chat settings → Agents → Commands** (ustawienia czatu, agenci, komendy). Zobacz [Artefakty na żądanie](../roleplay/commands.md#artifacts-on-demand).

### Pisanie własnej odpowiedzi

`/impersonate ask about the weather` pisze odpowiedź głosem twojej persony. Zobacz [Pisanie odpowiedzi za pomocą Impersonate](guided-and-impersonate.md#write-your-reply-with-impersonate).

## Komendy trybu Conversation

Te komendy działają wyłącznie w czacie Conversation.

| Komenda | Co robi |
| --- | --- |
| `/games` | Otwiera wybór zainstalowanych gier. `/game` i `/play` robią to samo. |
| `/selfie` | Wysyła selfie za pomocą agenta Illustrator. Podaj postać, która je zrobi, albo wpisz `me` dla swojego selfie, a potem opisz obraz. Zobacz [Poproś o selfie ręcznie](../conversation/selfies.md#ask-for-a-selfie-by-hand). Dodaj `with="Name, Name"` dla selfie grupowego. Format: `/selfie [name or me] [with="Name, Name"] [what it should show]`. |
| `/video` | Sprawia, że postać wysyła krótką wiadomość wideo, zgodnie z ustawieniami **Video messages** (wiadomości wideo) czatu. Zobacz [Wiadomości wideo](../conversation/selfies.md#video-messages). Format: `/video [name (optional)]`. |
| `/lastcard` | Zaczyna partię Last Card z postaciami z czatu. |
| `/chess` | Zaczyna partię szachów jeden na jednego z postacią. |
| `/poker` | Zaczyna partię pokera Texas Hold'em z postaciami. |
| `/8ball` | Zaczyna partię bilarda 8-ball jeden na jednego z postacią. `/pool` robi to samo. |
| `/status` | Ustawia lub czyści status obecności postaci. Format: `/status [online, idle, dnd, offline or clear] [name]`. |

Komendy gier otwierają ekran przygotowania danej gry, a każda pojawia się tylko wtedy, gdy zainstalowany jest agent tej gry. W jednym czacie można prowadzić jedną grę naraz. Zobacz [Gry stołowe](../conversation/table-games.md).

Komenda `/status` nadpisuje obecność postaci. Status może mieć wartość `online`, `idle`, `dnd` (nie przeszkadzać) albo `offline`. `clear` usuwa nadpisanie. W czacie z kilkoma postaciami dopisz na końcu imię.

```text
/status idle
/status online Alice
```

## Powiązane przewodniki

- [Generowanie z instrukcją i Impersonate](guided-and-impersonate.md): `/guided`, `/impersonate` i szybkie odpowiedzi.
- [Wysyłanie i strumieniowanie wiadomości](sending-and-streaming.md#the-plus-menu): menu plusa, które uruchamia za ciebie popularne komendy.
- [Działania na wiadomościach: edycja, usuwanie, swipe, ponowne generowanie](messages.md): `/continue`, `/hide` i `/goto` w praktyce.
- [Makra promptów](../prompts/macros.md): makra w podwójnych nawiasach klamrowych, których możesz używać w wiadomościach.
