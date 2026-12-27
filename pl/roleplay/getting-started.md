# Tryb Roleplay: pierwsze kroki

Tryb Roleplay to tryb czatu przeznaczony do opowieści. Za wiadomościami dodaje obszar sceny (tło i sprite'y postaci) oraz pasek HUD (heads-up display) ze szczegółami opowieści. Agent to pomocnik, który działa obok odpowiedzi, na przykład taki, który śledzi pogodę albo wybiera sprite'a.

Wybierz tryb Roleplay do sceny z opowieści. Do zwykłego pisania wiadomości wybierz [tryb Conversation](../conversation/getting-started.md), a do uporządkowanej gry z drużyną, walką i rzutami kością – [Game Mode](../game/getting-started.md). Bez generowania obrazów tryb Roleplay działa jako czat czysto tekstowy: miejsca na sprite'y zostają puste, tło ma jednolity kolor, a pasek HUD nadal śledzi opowieść.

## Rozpocznij roleplay

Zanim zaczniesz: dodaj konto w panelu **Połączenia**. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

1. Kliknij **Czaty** na górnym pasku, a potem kliknij zakładkę **RP**.
2. Kliknij przycisk **+** u góry listy czatów. Jego podpowiedź brzmi **Nowy roleplay**.

Czat otwiera się z panelem **Chat Settings** (ustawienia czatu) i pięciokrokowym kreatorem konfiguracji. Wymagane jest tylko konto. Wszystko da się zmienić później.

1. **Name & Connection** (nazwa i połączenie). Nadaj roleplayowi nazwę (opcjonalnie) i wybierz, które połączenie ma odpowiadać.
2. **Pick a Preset** (wybór presetu). Preset ustala strukturę promptu i wartości generowania. Domyślny sprawdza się w większości czatów.
3. **Persona & Characters** (persona i postacie). Wybierz swoją personę i postacie w scenie. W tym kroku przycisk **Create your persona** (utworzenie własnej persony) może zbudować dla ciebie personę na podstawie kilku pytań. Zobacz [Player Setup](../characters/interactive-onboarding.md).
4. **Attach Lorebooks** (dołączenie lorebooków). Lorebook to zbiór faktów o świecie, które AI czyta, gdy pojawiają się ich słowa kluczowe. Ten krok jest opcjonalny.
5. **Enable Agents** (włączenie agentów). Wybierz agentów, którzy działają w tym czacie. Później zmienisz to w **Chat Settings → Agents** (ustawienia czatu, agenci).
   Nowa instalacja nie zawiera agentów. Najpierw zainstaluj wybranych agentów, takich jak **Background**, **Expression Engine**, **World State** lub **Combat**, w **Agents → Agent Organizer** (Agenci → Agent Organizer). Zobacz [Agenci: pomocnicy AI na twoich czatach](../agents/agents-overview.md).

Po zakończeniu widzisz czat z polem wiadomości. Wpisz pierwszą wiadomość i ją wyślij.

## Obszar sceny: tło, sprite'y i HUD

- **Tło**: obraz obejmujący całą scenę za wiadomościami, który przy zmianie płynnie się przenika. Agent **Background** (tło) może wybierać je co turę, albo możesz ustawić stałe tło dla czatu. Zobacz [Tła w trybie Roleplay](backgrounds.md).
- **Sprite'y**: obrazki postaci na obszarze sceny. Pojawić się może każda postać z włączonymi sprite'ami. Postać musi mieć sprite'y wgrane na swoją kartę. Bez nich jej miejsce zostaje puste. Zobacz [Sprite'y postaci](../characters/sprites.md).
- **HUD**: twoje trackery (data, godzina, pogoda, lokalizacja, obecne postacie, ekwipunek, zadania, statystyki). Włączasz je w **Chat Settings → Agents**. Zobacz [Pasek HUD i trackery w trybie Roleplay](hud-and-trackers.md).

### Sterowanie wyświetlaniem sprite'ów

Otwórz **Chat Settings** (przycisk z suwakami w czacie), przejdź do **Agents** i znajdź kartę **Expression Engine**. To agent, który dobiera wyrazy twarzy sprite'ów. Te kontrolki pojawiają się, gdy co najmniej jedna postać ma włączone sprite'y.

| Kontrolka | Co robi |
| --- | --- |
| **Sprite Source** (źródło sprite'ów) | Wybierz **Expressions** (wyrazy twarzy), **Full-body** (całe sylwetki) albo oba. Jedno z nich musi pozostać włączone. |
| **Expression Size** (rozmiar wyrazów twarzy), **Full-body Size** (rozmiar całych sylwetek) | Ustawiają, jak duży jest każdy rodzaj sprite'ów. |
| **Expression Opacity** (krycie wyrazów twarzy), **Full-body Opacity** (krycie całych sylwetek) | Ustawiają, na ile przezroczysty jest każdy rodzaj. |
| **Default Side** (domyślna strona) | **Left** (lewa) lub **Right** (prawa): strona, po której pojawiają się nowe sprite'y. |
| **Expression Avatars** (awatary z wyrazami twarzy) | Gdy jest włączone, awatary przy wiadomościach pokazują aktualny sprite z wyrazem twarzy postaci. |

Cztery suwaki rozmiaru i krycia zapisują się tylko w tej przeglądarce. Nie synchronizują się z innymi urządzeniami.

Aby przesunąć sprite'y ręcznie:

1. Kliknij **Arrange** (rozmieszczanie), przycisk na obszarze sceny. Zmienia się on w **Done** (gotowe).
2. Przeciągnij sprite'a, a potem kliknij mały ptaszek nad nim, żeby potwierdzić.
3. Kliknij **Done**, aby zakończyć. **Reset** (przywrócenie) usuwa wszystkie własne ustawienia położenia.

Aby ustawić wyraz twarzy wpisaną komendą, wyślij `/emote happy` dla całej sceny albo `/emote "Aria" angry` dla jednej postaci. Wyślij samo `/emote`, żeby wyświetlić listę wyrazów twarzy każdej postaci.

Jeśli to nie zadziałało: sprite'y wymagają wgranej biblioteki sprite'ów na karcie postaci. Bez niej agent od wyrazów twarzy działa, ale nie ma czego pokazać.

## Narzędzia czatu

Narzędzia czatu (wyszukiwanie, gałęzie, podsumowanie, aktywny kontekst, Agent activity, Author's Notes, Gallery) to sekcje panelu **Chat Settings**. Otwórz go przyciskiem z suwakami w czacie. Co robi każda z nich, opisuje przewodnik [Panel **Chat Settings** – przegląd](../chats/chat-settings.md). Zobacz też [Wydzielanie sekcji do osobnego okna](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

### Author's Notes

**Author's Notes** (notatki autora) to notatka, którą AI czyta przy każdej odpowiedzi. Służy do stałych przypomnień, takich jak zasada tonu albo ukryty fakt.

1. Otwórz **Chat Settings** i rozwiń **Author's Notes** pod **Agents**.
2. Wpisz notatkę, na przykład: "Utrzymuj mroczny, pełen napięcia ton."
3. Jeśli nie masz pewności, zostaw **Injection Depth** (głębokość wstawienia) bez zmian. To ustawienie decyduje, w którym miejscu czatu trafia notatka: 0 oznacza miejsce po najnowszej wiadomości, a 4 – cztery wiadomości przed końcem.

Przy dłuższej notatce przeciągnij na komputerze dolny róg pola. Author's Notes działa tak samo w trybie Game Mode i w trybie Conversation Mode.

## Agent activity

**Agent activity** (aktywność agentów) pokazuje, co zrobili agenci czatu. Pojawia się, gdy czat korzysta z agentów albo z Advanced Memory. Znajdziesz ją jako osobną sekcję tuż pod **Agents** w **Chat Settings**, na dole Tracker Panel, a na komputerze także na dole okna Trackers.

- Zakładka **Activity** (aktywność): wyniki zapisane przez agentów, zwane dymkami myśli. Możesz odrzucić pojedynczy wynik albo użyć **Clear all** (wyczyszczenie wszystkich). Pojawiają się tu też wyniki własnych agentów.
- Gdy agenci pracują, ikona sekcji zmienia się w kręcący się kołowrotek. Jeśli agent zawiedzie, na ikonie pojawia się kropka, która zostaje, dopóki nie otworzysz sekcji.
- Agenci, którzy zawiedli, są wymienieni z przyciskiem ponowienia. Możesz też zatrzymać działających agentów, ponownie uruchomić trackery i użyć **Clear Trackers** (wyczyszczenie trackerów).
- Zakładka **Injections** (wstawienia do promptu): widoczna tylko wtedy, gdy włączony jest **Debug mode** (tryb diagnostyczny) w **Settings → Advanced** (ustawienia, zaawansowane). Wymienia fragmenty promptu, które agenci piszący zapisali przed ostatnią odpowiedzią. Do tych agentów należą **Prose Guardian**, który przepisuje odpowiedzi zgodnie z twoimi zasadami stylu, oraz **Narrative Director**, który steruje fabułą. Fragment można obejrzeć, edytować i uruchomić ponownie. Edycja zmienia tylko to, co zostaje użyte przy ponownym generowaniu tej samej odpowiedzi, więc ponowne generowanie pozostaje powtarzalne. Nie zmienia odpowiedzi widocznej na ekranie.

Wszystkich agentów opisuje przewodnik [Agenci: pomocnicy AI w czatach](../agents/agents-overview.md). Agenta, który steruje fabułą, opisuje przewodnik [Narrative Director i Secret Plot](narrative-director.md).

## Walka i sceny

- Tryb Roleplay ma lekką warstwę walki. Zainstaluj i dodaj agenta Combat, a potem kliknij **Encounter** (starcie) nad polem czatu. Zobacz [Starcia bojowe (Roleplay)](combat-encounters.md).
- Scena to boczna gałąź na retrospekcję albo poboczną lokalizację. Zobacz [Sceny: odgałęzienie roleplayu](scenes.md).
- Jak sterować fabułą, opisuje przewodnik [Narrative Director i Secret Plot](narrative-director.md).
- Aby grać według zasad stołowych, z rzutami kośćmi i testami umiejętności oraz arkuszami postaci, zobacz [Roleplay: gra z zestawem zasad](rulesets.md).

## Wybór modeli

Połączenie czatu pisze prozę postaci. Mocniejszy model lepiej zachowuje spójny sposób wypowiedzi postaci w długich scenach. Połączenia agentów wykonują małe, uporządkowane zadania, na przykład odczyt stanu albo wybór wyrazu twarzy, a małe modele potrafią się w nich mylić. Wielu użytkowników prowadzi czat na mocnym modelu, a agentów na szybkim i tanim. Jeśli wartości na pasku HUD albo sprite'y są często błędne, przenieś agentów na mocniejszy model. Ustawienia samplera opisuje przewodnik [Parametry generowania](../prompts/generation-parameters.md).

## Komendy

<a id="turn-on-a-command"></a>
<a id="illustrations"></a>
<a id="sound-cues"></a>
<a id="artifacts-on-demand"></a>
<a id="whispers-and-secrets"></a>
<a id="notes-in-a-merged-group"></a>
<a id="your-private-notes"></a>
<a id="video-clips"></a>
<a id="character-interruptions"></a>

Komendy to opcjonalne działania, które postać może podejmować samodzielnie. Zapisuje je w swojej odpowiedzi jako krótki tekst w nawiasach kwadratowych, na przykład `[illustrate: ...]`. Postacie mogą pokazywać [ilustracje](commands.md#illustrations) i [klipy wideo](commands.md#video-clips), odtwarzać [krótkie dźwięki](commands.md#sound-cues), tworzyć [artefakty ze świata opowieści](commands.md#artifacts-on-demand), [szeptać sekrety](commands.md#whispers-and-secrets), prowadzić [prywatne notatki](commands.md#your-private-notes), rzucać kośćmi, rozpoczynać walkę i [ci przerywać](commands.md#character-interruptions). [Włącz je](commands.md#turn-on-a-command) w **Chat Settings → Agents → Commands** (Ustawienia czatu → Agenci → Komendy). Opis każdej komendy i jej wymagań znajdziesz w przewodniku [Komendy w trybie Roleplay](commands.md).

## Echo Chamber

**Echo Chamber** to opcjonalny agent, który dodaje symulowaną publiczność reagującą na scenę na żywo. Działa jak czat transmisji na żywo i publikuje nową reakcję w ustalonych odstępach czasu. Włącz go w **Chat Settings → Agents**, na karcie **Echo Chamber**.

- Na komputerze przeciągnij pasek tytułu, żeby przesunąć okno, a krawędź, żeby zmienić jego rozmiar. Przypnij je, żeby pozostało otwarte. **X** zwija je do przycisku, który możesz przesuwać.
- Na telefonie zaczyna jako niewielkie okno nad wiadomościami. Przeciągnij pasek tytułu, aby je przesunąć, albo krawędź lub narożnik, aby zmienić rozmiar. **Przypnij okno** utrzymuje okno otwarte po dotknięciu innego miejsca, a **Zablokuj okno** zapobiega przypadkowemu przesunięciu.
- Jego wygląd zależy od ustawienia **Chat widget style** (styl widgetów czatu) w **Settings → Appearance → App** (ustawienia, wygląd, aplikacja). Każdy czat zapamiętuje jego układ.

## Wybory CYOA

CYOA to skrót od Choose Your Own Adventure, czyli "wybierz własną przygodę". Agent CYOA Choices jest domyślnie wyłączony i działa tylko w trybie Roleplay. Po włączeniu dodaje pod odpowiedzią klikalne przyciski wyboru, a kliknięcie jednego z nich wysyła go jako twoją kolejną wiadomość. Kliknij **Re-roll** (ponowne losowanie), żeby dostać nowy zestaw wyborów, albo **Guided** (sterowane losowanie), żeby wpisać, co ma robić nowy zestaw. Żeby połączyć kilka wyborów albo najpierw poprawić wybór, włącz **Add CYOA choices to the message box instead of sending them** (dodawanie wyborów CYOA do pola wiadomości zamiast ich wysyłania) w **Settings → General → Input & Editing** (ustawienia, ogólne, wprowadzanie i edycja). Kliknięcie wyboru dodaje wtedy jego tekst do pola wiadomości.

## Rozwiązywanie problemów

| Objaw | Rozwiązanie |
| --- | --- |
| Wartość na pasku HUD jest błędna. | Popraw ją ręcznie i zablokuj, żeby kolejne uruchomienie jej nie zmieniło. Zobacz [Pasek HUD i trackery w trybie Roleplay](hud-and-trackers.md). Jeśli wartości są często błędne, użyj mocniejszego modelu dla agentów. |
| Sprite'y się nie zmieniają. | Sprawdź, czy postać ma bibliotekę sprite'ów. Możesz też użyć `/emote`. |
| Tło nigdy się nie zmienia. | Agent **Background** wybiera z twojej biblioteki, więc dodaj więcej teł. Zobacz [Tła w trybie Roleplay](backgrounds.md). |
| Ponownie wygenerowana odpowiedź wciąż idzie w złym kierunku. | Włącz **Debug mode**, otwórz **Agent activity → Injections**, a potem edytuj albo uruchom ponownie zapisany fragment, zanim wygenerujesz odpowiedź jeszcze raz. |

Więcej pomocy znajdziesz w przewodniku [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md).

## Powiązane przewodniki

- [Komendy w trybie Roleplay](commands.md)
- [Tła w trybie Roleplay](backgrounds.md)
- [Pasek HUD i trackery w trybie Roleplay](hud-and-trackers.md)
- [Starcia bojowe (Roleplay)](combat-encounters.md)
- [Narrative Director i Secret Plot](narrative-director.md)
- [Roleplay: gra z zestawem zasad](rulesets.md)
- [Sceny: odgałęzienie roleplayu](scenes.md)
- [Sprite'y postaci](../characters/sprites.md)
- [Łączenie czatu Conversation z czatem Roleplay lub Game](../chats/connected-chats.md)
- [Makra](../prompts/macros.md)
