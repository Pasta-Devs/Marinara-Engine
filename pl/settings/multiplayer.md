# Tryb wieloosobowy

Rozpocznij ze znajomymi nową wspólną sesję w trybie Conversation, Roleplay lub Game mode. Każdy uruchamia własną aplikację Marinara Engine. Tylko host potrzebuje konta AI do odpowiedzi. Możesz użyć istniejącego czatu jako źródła konfiguracji, ale jego wiadomości, notatki i wspomnienia pozostają prywatne.

> **Ostrzeżenie:** Graj tylko z osobami, którym ufasz. Host widzi twój adres sieciowy, może zachować to, co udostępniasz, i wysłać to do swoich usług AI. Nigdy nie udostępniaj danych logowania, kluczy API ani danych osobowych i nie instaluj plików, rozszerzeń ani klientów od hosta.

## Włączanie trybu wieloosobowego

1. Ustaw `MULTIPLAYER_ENABLED=true` w pliku `.env` aplikacji Marinara Engine każdego gracza. Działa tylko dokładna wartość `true`. Aby znaleźć plik, zobacz [Edycja pliku .env](../CONFIGURATION.md#edit-the-env-file).
2. Uruchom ponownie każdą aplikację Marinara Engine.
3. Otwórz **Ustawienia → Zaawansowane → Tryb wieloosobowy**. Przeczytaj ostrzeżenie i wybierz **Włącz tryb wieloosobowy**.

Tryb wieloosobowy jest domyślnie wyłączony. Te kroki udostępniają kontrolki. Nikt się nie łączy, dopóki nie zaczniesz hostować lub nie dołączysz.

<a id="prepare-the-hosts-https-address"></a>

## Przygotowanie adresu HTTPS hosta

Wybierz nazwę dostępną dla aplikacji gości i osobny port pokoju, na przykład `7861`. Zezwól graczom na dostęp do tego portu przez zaporę. Zwykły port aplikacji Marinara Engine pozostaw prywatny. Marinara nie przekierowuje portów za ciebie.

Host potrzebuje certyfikatu dla tej nazwy od urzędu, któremu ufają aplikacje gości. Jeśli istniejące `SSL_CERT` i `SSL_KEY` spełniają już oba wymagania, a `MULTIPLAYER_SSL_CERT` i `MULTIPLAYER_SSL_KEY` są puste, przejdź do sekcji [Hostowanie pokoju](#host-a-room).

Na przykład przy korzystaniu z usługi Tailscale połącz wszystkie komputery z aplikacją Marinara Engine z tą samą prywatną siecią Tailscale. Włącz MagicDNS i HTTPS w [ustawieniach DNS usługi Tailscale](https://tailscale.com/docs/how-to/set-up-https-certificates). Wystawienie certyfikatu umieszcza pełną nazwę urządzenia hosta w publicznym rejestrze.

1. Otwórz terminal w prywatnym folderze na komputerze hosta. Zastąp `host.example.ts.net` pełną nazwą hosta w sieci Tailscale i uruchom [polecenie certyfikatu](https://tailscale.com/docs/reference/tailscale-cli#cert).

   ```bash
   tailscale cert --cert-file=room.crt --key-file=room.key host.example.ts.net
   ```

2. Ustaw obie ścieżki w pliku `.env` hosta. Zastąp przykłady pełnymi ścieżkami do swoich plików. Klucz prywatny zachowaj na komputerze hosta.

   ```text
   MULTIPLAYER_SSL_CERT=/path/to/room.crt
   MULTIPLAYER_SSL_KEY=/path/to/room.key
   ```

3. Uruchom ponownie aplikację Marinara Engine hosta. Użyj tej samej pełnej nazwy w adresie pokoju, na przykład `https://host.example.ts.net:7861`.

Te dwa ustawienia dotyczą tylko pokoju. Gdy oba są puste, pokój używa `SSL_CERT` i `SSL_KEY`. Ustawienie tylko jednego blokuje hostowanie. Odnów certyfikat przed wygaśnięciem. Po zmianie certyfikatu uruchom ponownie aplikację Marinara Engine i wyślij nowe zaproszenie.

<a id="host-a-room"></a>

## Hostowanie pokoju

1. Wybierz **Utwórz wspólną sesję** lub **Grajcie razem**. Sprawdź konfigurację, swoją wyświetlaną nazwę i udostępniany tekst persony.
2. Wpisz **Twój adres HTTPS trybu wieloosobowego** i osobne hasło pokoju. Użyj co najmniej 12 znaków. Spacje na początku i końcu się nie liczą.
3. Wybierz **Rozpocznij hostowanie**. Otwiera to port pokoju.
4. Otwórz **Gracze** i wybierz **Kopiuj kod zaproszenia**. Wyślij kod gościom. Hasło wyślij osobno.
5. Sprawdź każdą prośbę w panelu **Gracze**. Przejrzyj postać gracza i wybierz **Zatwierdź**, żeby udostępnić historię pokoju.

Zaproszenia wygasają po 30 minutach. **Zastąp zaproszenie** i **Odwołaj zaproszenie** uniemożliwiają nowym gościom użycie starego kodu. Żeby rozłączyć dopuszczonego gościa, wybierz **Usuń gracza**. Sesja gościa trwa do 12 godzin.

## Dołączanie do pokoju

1. Otwórz **Dołącz do sesji** we własnej aplikacji Marinara Engine. Wklej kod w polu **Kod zaproszenia** i wybierz **Przejrzyj zaproszenie**.
2. Sprawdź nazwę pokoju. Porównaj **Odcisk hosta** z hostem przez zaufany kanał. Marinara sprawdza łańcuch certyfikatów, nazwę hosta i odcisk przed wysłaniem hasła.
3. Wpisz hasło pokoju i sprawdź udostępnianą wyświetlaną nazwę oraz tekst persony.
4. Wybierz **Poproś o dołączenie**. Pokój otworzy się po zatwierdzeniu cię przez hosta.

Jeśli zaproszenie nie działa, sprawdź [adres pokoju i certyfikat](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems). Plik APK dla środowiska Termux nie pozwala dołączyć jako gość, a Marinara działająca na samym telefonie nie ma trybu wieloosobowego.

<a id="play-game-mode-as-a-party"></a>

## Gra w trybie Game mode jako drużyna

1. Jako host sprawdź drużynę w panelu **Gracze** i wybierz **Rozpocznij grę**. Towarzysze AI są opcjonalni.
2. Jako gość otwórz **Stan gry**, żeby sprawdzić postać, torbę, zadania drużyny i odkryte miejsca. Wybierz przedmiot, zdolność, cel podróży lub sugerowaną akcję, żeby dodać je do wersji roboczej wiadomości. **Rzuć kośćmi** rozpoczyna w pustej wersji roboczej rzut, który można edytować.
3. Przed wysłaniem otwórz **Postać**, żeby edytować sekcję **Karta postaci** lub zarządzać sekcją **Twoja torba**. Zobacz [Zarządzanie postacią](#manage-your-character).
4. Wybierz **Wyślij akcję** lub **Pas**. Host może też grać z widoku **Ekran Game**. Użyj **Edytuj akcję**, żeby zmienić ruch, gdy drużyna wciąż podejmuje decyzje.

Mistrz gry rozstrzyga rundę, gdy wszyscy są gotowi. Nowi gracze i zmiany person wchodzą w życie w następnej rundzie. Jeśli ktoś się rozłączy, host może poczekać, wybrać **Odnotuj pas** dla tego gracza lub **Usuń gracza**.

Host steruje automatycznymi odpowiedziami oraz opcjami **Wstrzymaj sesję** i **Wznów sesję**. Domyślny limit to 100 tur generowania na sesję hostowania. Tura grupowa lub konfiguracja gry może wymagać kilku wywołań modelu.

Jeśli runda zatrzyma się w trakcie, gra czeka na hosta. **Ponów rundę** ponownie wykorzystuje wysłane akcje, gdy mistrz gry jeszcze nie odpowiedział. W przeciwnym razie **Wznów sesję** rozpoczyna następną rundę.

Wybierz **Wyjdź**, żeby rozłączyć się jako gość, lub **Zakończ hostowanie**, żeby zakończyć pokój dla wszystkich. Wyłączenie trybu wieloosobowego lub ponowne uruchomienie twojej aplikacji kończy jej aktywne połączenie. Marinara nigdy nie łączy się automatycznie po ponownym uruchomieniu.

<a id="manage-your-character"></a>

### Zarządzanie postacią

Jako gość możesz wprowadzać zmiany między turami, gdy drużyna decyduje, co zrobić. Po wysłaniu akcji lub spasowaniu poczekaj do następnej rundy. Podczas walki korzystaj z kontrolek walki.

- W sekcji **Karta postaci** zmień opis, klasę, zdolności, mocne lub słabe strony. Wybierz **Zapisz kartę**. Zmienia to postać w tej grze.
- W sekcji **Character progression** (rozwój postaci) wybierz pole i wartość, a potem **Apply change** (zastosowanie zmiany). Dostępne opcje zależą od zestawu zasad i poziomu postaci.
- W sekcji **Twoja torba** wybierz przedmiot. Możesz zmienić jego nazwę lub rozdzielić stos. Żeby przekazać zwykły przedmiot, ustaw **Ilość**, wybierz gracza i kliknij **Daj**. Żeby przekazać wyposażenie, najpierw je zdejmij i usuń powiązanie z postacią. Wybierz gracza i kliknij **Offer** (zaoferowanie).
- Gdy ktoś oferuje ci wyposażenie, wybierz **Accept gear** (przyjęcie wyposażenia) lub **Odrzuć**. Przedmiot, który wygląda nieszkodliwie, nadal może zadać obrażenia, gdy go przyjmiesz. Oferta wygasa, gdy którekolwiek z was wyśle akcję lub spasuje.
- Zasady gry określają, które przedmioty można założyć, powiązać z postacią lub włączyć. Te zmiany nie kończą twojej tury.
- **Use and submit turn** (użycie i wysłanie tury) natychmiast zużywa przedmiot lub ładunek i informuje mistrza gry o tym, co się stało. Tego ruchu nie można później edytować. Żeby najpierw opisać ruch, wybierz zamiast tego przedmiot w panelu **Stan gry**.

### Wspólna podróż i walka

- W panelu **Stan gry** otwórz **Party map** (mapa drużyny) i wybierz odkryte miejsce. Doda to propozycję podróży do wersji roboczej wiadomości. Po zakończeniu rundy mistrz gry decyduje, dokąd idzie drużyna.
- W walce poczekaj na turę swojej postaci. Wybierz akcję i postępuj zgodnie ze wskazówkami, żeby wskazać cel lub pole. Jeśli stracisz połączenie, host może przejąć sterowanie. Po ponownym dołączeniu sprawdź, czyja jest tura, zanim wykonasz akcję.
- Otwórz **Party minigames** (minigry drużynowe), żeby zagrać w **Match the runes** (dopasowywanie run) lub **Pick the lock** (otwieranie zamka). Wszyscy dostają to samo wyzwanie na daną rundę. W przypadku **Quick-time event** (zdarzenie zręcznościowe) uruchom licznik, gdy wszystko będzie gotowe. Wybierz **Submit result as my action** (wysłanie wyniku jako mojej akcji), żeby przesłać wynik mistrzowi gry. Zużywa to twoją turę.

<a id="share-a-scene"></a>

## Udostępnianie sceny

1. Otwórz **Shared scene** (wspólna scena) w pokoju. Aby umożliwić graczom udostępnianie podglądów, host wybiera **Allow guests to replace the shared scene** (zezwolenie gościom na zastępowanie wspólnej sceny).
2. Wybierz obraz lub plik audio o rozmiarze do 24 MB. Host może też wybrać film. Sprawdź podgląd przed udostępnieniem. Dźwięk trwa do 5 sekund, a zapętlony film bez dźwięku obejmuje pierwsze 3 sekundy.
3. Wybierz **Share with everyone** (udostępnienie wszystkim). Każdy w pokoju, także gracz dołączający później, może otworzyć podgląd. Wybierz **Odtwórz**, żeby usłyszeć dźwięk lub uruchomić pętlę.
4. Żeby usunąć podgląd, nadawca lub host wybiera **Clear for everyone** (usunięcie u wszystkich).

Oryginalny plik pozostaje na twoim urządzeniu. Aplikacja hosta przechowuje jeden podgląd, dopóki ktoś go nie zastąpi, nie usunie lub nie zakończy hostowania. Marinara pomija podglądy w historii czatu i żądaniach do AI.

<a id="what-works-in-a-shared-room"></a>

## Co działa we wspólnym pokoju

Wszystko działa w aplikacji hosta. Gość nigdy nie uruchamia poleceń ani kodu na potrzeby pokoju we własnej aplikacji, a jeśli pokój nie zezwala na komendę, nie zostaje ona uruchomiona, a pole wiadomości wyjaśnia dlaczego.

| Funkcja | We wspólnym pokoju |
| --- | --- |
| Wiadomości i `/send` | Każdy gracz może pisać. `/send` wysyła bez automatycznej odpowiedzi. W trybie Game mode wiadomości trafiają do rundy. |
| `/roll`, `/r`, `/dice` | Każdy gracz może rzucać kośćmi. Wynik pokazuje się z jego nazwą. W trybie Game mode rzut liczy się jako akcja gracza w rundzie. |
| Generowanie i `/trigger` | Każdy gracz może poprosić o odpowiedź w trybach Conversation i Roleplay. Tryb Game mode nie ma osobnego wyzwalania: runda jest rozstrzygana, gdy wszyscy są gotowi. |
| Inne komendy slash | Niedostępne. |
| Czaty grupowe | Host wybiera postacie AI. `{{user}}` oznacza personę hosta, a nie ostatniego gościa, który zabrał głos. |
| Harmonogramy trybu Conversation | Uruchamia je tylko host. Wstrzymują się, gdy przez 45 sekund nie wykryto żadnego gracza, i nigdy nie działają w trybie Game mode. |
| Wspomnienia, zmiany harmonogramu, reakcje | Pozostają w czacie tego pokoju. Nigdy nie zmieniają wspomnień postaci w innych czatach. |
| Notatki, szepty i maski w trybie Roleplay | Prywatne notatki pozostają prywatne. Szept widzi tylko gracz, do którego jest skierowany, ale host nadal go przechowuje. Goście widzą tylko określenie z maski, nigdy jej prawdę. Agenci nigdy nie czytają szeptów ani prawdy ukrytej za maską. |
| Sceny między czatami i przypomnienia w przeglądarce | Niedostępne. Zamiast tego opisz scenę w czacie lub użyj harmonogramów trybu Conversation. |
| Lorebooki | Tylko lorebooki dołączone do pokoju przez hosta. Globalne lorebooki i wspomnienia z innych czatów są pomijane. |
| Trackery, podsumowania i stan gry | Gracze widzą tylko publiczne części. Ukryte rozumowanie, prompty debugowania i prywatne notatki mistrza gry pozostają u hosta. |
| Akcje, arkusze i torby w grze | Każdy gość widzi własne statystyki i torbę, publiczne zadania i odkryte miejsca. Zobacz [Gra w trybie Game mode jako drużyna](#play-game-mode-as-a-party). |
| Walka | Host prowadzi walkę. Każdy gość dowodzi własną postacią i może działać tylko w swojej turze. |
| Sugerowane odpowiedzi i kości | Wybranie sugerowanej odpowiedzi (tryby Conversation i Roleplay) lub użycie selektora kości (wszystkie tryby) wypełnia wersję roboczą wiadomości, którą możesz sprawdzić przed wysłaniem. |
| Własne narzędzia, rozszerzenia i urządzenia | Gość nie może uruchamiać kodu innego gracza, używać funkcji urządzenia, takich jak haptyka, ani instalować pakietów przez zaproszenie. |

Każda wiadomość tekstowa może mieć do 8 000 znaków. Nie ma stałego limitu liczby osób ani postaci AI, ale duży pokój zależy od komputera i sieci hosta oraz okna kontekstu modelu.

## Powiązane przewodniki

- [Przegląd ustawień](settings-overview.md#the-advanced-tab)
- [Konfiguracja serwera](../CONFIGURATION.md#optional-multiplayer)
- [Udostępnianie przez HTTPS](../REMOTE_ACCESS.md#serving-over-https)
- [Rozwiązywanie problemów: połączenie lub tury w trybie wieloosobowym](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems)
