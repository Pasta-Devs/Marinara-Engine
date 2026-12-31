# Rozwiązywanie problemów w aplikacji Marinara Engine

Znajdź swój objaw i wykonaj opisaną naprawę. Większość problemów znika po ponownym uruchomieniu aplikacji Marinara.

- **Aplikacja desktopowa:** wybierz **Quit Marinara Engine** (Zakończ Marinara Engine) w menu ikony w zasobniku, a potem uruchom aplikację ponownie. Jeśli twój system Linux nie pokazuje ikon w zasobniku, naciśnij w oknie <kbd>Ctrl</kbd>+<kbd>Q</kbd>.
- **Aplikacja na system Android, aplikacja na iPhone'a i iPada:** zamknij ją przesunięciem na liście ostatnich aplikacji, a potem otwórz ponownie. Jeśli aplikacja jest połączona z innym urządzeniem, uruchom ponownie aplikację Marinara na tamtym urządzeniu.
- **Pozostałe instalacje:** użyj programu uruchamiającego (`start.bat`, `start.sh` lub `start-termux.sh`).

## Od czego zacząć

1. Odśwież stronę z pominięciem pamięci podręcznej: <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> w systemie Windows lub Linux, <kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> na komputerze Mac.
2. Zajrzyj do konsoli serwera (okna terminala, w którym działa Marinara) i poszukaj czerwonych linii z błędami. Zwykle nazywają one prawdziwy problem. Jeśli serwer działa na innym urządzeniu lub w innym środowisku (NAS, VPS, kontener Docker), otwórz **Settings → Advanced → Open console** (ustawienia → zaawansowane → otwórz konsolę), żeby przeczytać te same wpisy w aplikacji. Aplikacja desktopowa nie ma okna konsoli. Zapisuje te wpisy w pliku `logs/server.log` w swoim [folderze danych](installation/desktop-app.md#find-your-data-and-settings).
3. Jeśli chcesz poprosić o pomoc, najpierw włącz **Debug mode** (tryb diagnostyczny). Zobacz [Uzyskiwanie dalszej pomocy](#get-more-help).

<a id="my-character-does-not-reply"></a>

## Postać nie odpowiada

Sprawdź po kolei poniższe punkty.

1. Poszukaj powiadomienia (krótkiego komunikatu u góry ekranu). Zwykle nazywa ono problem. Zobacz [Błędy połączeń i generowania](#connection-and-generation-errors).
2. Sprawdź, czy czat ma konto i model: otwórz **Chat settings** (ustawienia czatu) i spójrz na połączenie. Jeśli połączenia nie ma, dodaj konto w panelu **Connections** (Połączenia). Zobacz [Łączenie z dostawcą AI](connections/connecting-to-a-provider.md).
3. Sprawdź, czy klucz API jest poprawny i czy na koncie są środki. Błędny klucz albo puste saldo to częsta przyczyna.
4. Sprawdź nazwę modelu, a przy serwerze lokalnym, takim jak Ollama albo LM Studio, to, czy serwer działa.
5. Wyślij wiadomość jeszcze raz albo wybierz inny model.

Jeśli nic nie pomaga, włącz **Debug mode** i przeczytaj konsolę serwera. Zobacz [Uzyskiwanie dalszej pomocy](#get-more-help).

<a id="app-not-loading-on-mobile--another-device"></a>

## Aplikacja nie wczytuje się na telefonie / innym urządzeniu

Telefon, tablet lub inny komputer nie może otworzyć aplikacji Marinara. Instrukcje konfiguracji znajdziesz w sekcji [Dostęp z telefonu lub tabletu](REMOTE_ACCESS.md#access-from-a-phone-or-tablet).

Najczęściej chodzi o jedną z tych trzech rzeczy:

- **Adres.** Strona przekracza limit czasu. Serwer nasłuchuje na `127.0.0.1` (tylko ten komputer), chyba że ustawisz `HOST=0.0.0.0`. Programy uruchamiające ustawiają tę wartość. Przy `pnpm start` lub aplikacji desktopowej ustaw ją samodzielnie. W przypadku aplikacji desktopowej zobacz [Zezwól innym urządzeniom na połączenie](installation/desktop-app.md#let-other-devices-connect). W przypadku kontenera Docker opublikuj port: zobacz [Otwieranie aplikacji Marinara z innego urządzenia](installation/containers.md#open-marinara-from-another-device). Marinara działająca w aplikacji na system Android albo w aplikacji na iPhone'a i iPada odpowiada tylko tej aplikacji.
- **Sieć.** Oba urządzenia muszą być w tej samej sieci Wi-Fi, a żadna zapora sieciowa nie może blokować portu. Domyślny port to `7860` albo ten ustawiony w `PORT`.
- **Logowanie.** Strona pokazuje **Access blocked** (dostęp zablokowany) lub zwraca **403**. Ustaw logowanie za pomocą jednorazowego kodu konfiguracji z dziennika serwera lub w **Settings → Advanced → Access** (ustawienia, zaawansowane, dostęp). Zobacz [Opcja 1: logowanie](REMOTE_ACCESS.md#option-1-login-recommended). Jeśli ustawiona jest zmienna `IP_ALLOWLIST`, dodaj do niej adres urządzenia lub usuń tę zmienną: urządzenie spoza listy otrzymuje **403** nawet z ustawionym logowaniem.

Więcej przyczyn:

- **Proxy albo tunel na tym samym komputerze.** Odwrotne proxy albo tunel na tym samym komputerze wymaga logowania i musi dodawać nagłówek przekazywania, na przykład `X-Forwarded-For`. nginx i HAProxy domyślnie go nie dodają; zobacz [Dodawanie nagłówka przekazywania](REMOTE_ACCESS.md#add-a-forwarding-header). Bezpośredni ruch przez Tailscale jest domyślnie zaufany. Ruch od osób korzystających z Tailscale Serve lub Funnel jest traktowany jako przekazywany przez proxy i wymaga logowania. Ruch przez mostek Docker na tym samym hoście jest zaufany tylko dopóty, dopóki nie ustawiono logowania, `IP_ALLOWLIST` ani `TRUSTED_AUTH_PROXY`.
- **Własna nazwa tego komputera.** Wejście przez nazwę, która w `/etc/hosts` wskazuje na `127.0.0.1`, jest traktowane jako ruch przekazywany przez proxy. Zamiast niej użyj `localhost`, `127.0.0.1`, nazwy hosta komputera albo nazwy `*.localhost`.
- **Too many wrong passwords** (zbyt wiele błędnych haseł). Odczekaj 15 minut, a potem się zaloguj. Nie pamiętasz hasła? Uruchom `node scripts/reset-login.mjs` w folderze aplikacji Marinara na komputerze, na którym działa Marinara. W kontenerze Docker uruchom `docker exec <container> node scripts/reset-login.mjs`. Ponowną próbę umożliwia też restart serwera.
- **Untrusted request host** (niezaufany host żądania). W przypadku domeny publicznej albo domeny odwrotnego proxy dopisz jej dokładną nazwę hosta do `TRUSTED_HOSTS` w pliku `.env`. Bezpośrednie adresy IP są nadal akceptowane.
- **Prośba o logowanie przy lokalnej nazwie.** Urządzenie z `IP_ALLOWLIST`, z sieci Tailscale albo wpuszczone przez flagę [pominięcia ochrony w sieci prywatnej](REMOTE_ACCESS.md#private-network-bypass-reference) pomija hasło tylko wtedy, gdy otwiera aplikację Marinara przez adres IP, własną nazwę tego komputera albo nazwę z `TRUSTED_HOSTS`. Inne nazwy `.local` i `.home.arpa` oraz jednoczłonowe nazwy wymagają logowania. Otwórz aplikację Marinara przez adres IP albo dopisz tę nazwę do `TRUSTED_HOSTS` w pliku `.env`. W kontenerze Docker dopisz nazwę w sieci LAN, której używasz. Dziennik serwera podaje urządzenie i nazwę.
- **Too many wrong admin secrets** (zbyt wiele błędnych sekretów administratora). Po 10 różnych błędnych sekretach administratora w ciągu 15 minut ryzykowne działania z tego urządzenia kończą się błędem **429 Too Many Requests**. Odczekaj 15 minut albo zrestartuj serwer, a potem wpisz poprawny sekret w **Admin access** (dostęp administracyjny).
- **Ryzykowne działania zablokowane** (kopie zapasowe, czyszczenie danych, aktualizacje) na tym urządzeniu. Utwórz sekret administratora na komputerze serwera i zapisz go na drugim urządzeniu. Zobacz [Dostęp administratora](REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- <a id="installing-as-a-pwa-on-android-chrome-fails-behind-a-login"></a>**Chrome w systemie Android nie instaluje aplikacji Marinara za logowaniem.** Użyj adresu HTTPS, zaloguj się i odśwież stronę po aktualizacji aplikacji Marinara. Aplikacja pobiera manifest z danymi uwierzytelniającymi, więc logowanie może pozostać włączone. Jeśli instalacja nadal jest niedostępna, sprawdź, czy proxy zwraca `/manifest.json` jako JSON, a nie stronę logowania lub błąd.

Zobacz [Dostęp zdalny](REMOTE_ACCESS.md) i [Najczęściej zadawane pytania](FAQ.md). Jeśli po aktualizacji dostęp został zablokowany, zobacz [Zablokowany dostęp po aktualizacji](REMOTE_ACCESS.md#locked-out-after-updating).

## Zablokowany zapis lub ustawienia, które nie zostają

Zapis niby się udaje, ale po przeładowaniu wraca stara wartość. Blokuje go ochrona przed żądaniami z innych witryn (CSRF), bo nie ufa temu adresowi przeglądarki. Widzisz czerwony baner z ostrzeżeniem, że zapisy będą po cichu przepadać, albo powiadomienie o tytule **Save blocked: missing CSRF header**, **Save blocked: cross-site request rejected** lub **Save blocked: origin not trusted**.

Pętla zwrotna, adresy sieci prywatnych, Tailscale i mostek Docker są zaufane automatycznie. Problem dotyczy głównie publicznego adresu IP albo nazwy domeny. Dopisz adres do `CSRF_TRUSTED_ORIGINS` w pliku `.env`, oddzielając kolejne adresy przecinkami. Baner ma przycisk **Copy** (kopiowanie), który wpisuje gotową linię. Restart nie jest potrzebny.

```bash
CSRF_TRUSTED_ORIGINS=http://203.0.113.10:7831,https://chat.example.com
```

<a id="connection-and-generation-errors"></a>

## Błędy połączeń i generowania

Błędy generowania pojawiają się jako powiadomienie u góry ekranu. Podaje ono przyczynę i zostaje na ekranie wystarczająco długo, żeby dało się je skopiować.

| Komunikat lub objaw | Rozwiązanie |
| --- | --- |
| **No API connection configured for this chat** | Czat nie ma konta. Dodaj je w panelu **Connections**, a potem wybierz je dla czatu. Zobacz [Łączenie z dostawcą AI](connections/connecting-to-a-provider.md). |
| Model nie przyjmuje jakiegoś parametru | Otwórz **Chat settings → Advanced parameters** (ustawienia czatu, parametry zaawansowane) i wyłącz przełącznik obok parametru, który podaje powiadomienie. |
| Model zgłasza, że parametr jest wymagany | Włącz przełącznik tego parametru. |
| **This model's chat template needs user and assistant messages to take turns** | Niektóre modele lokalne, na przykład modele z rodziny Mistral uruchamiane przez llama.cpp, wymagają wiadomości na przemian. Marinara łączy wiadomości następujące bezpośrednio po sobie i jeden raz próbuje ponownie. Jeśli problem nie znika, ustaw **Post-processing messages** (przetwarzanie wiadomości) na **Single user message** (jedna wiadomość użytkownika) w **Chat settings → Advanced parameters** albo udostępnij model z mniej restrykcyjnym szablonem czatu. |
| **The AI returned an empty response. Try sending your message again.** | Wyślij wiadomość ponownie. Jeśli to się powtarza, spróbuj innego modelu albo konta. |
| **The model declined this request** | Model odmówił napisania tej odpowiedzi. W trybie Game mode zobacz [Model odmawia napisania tury](game/getting-started.md#the-model-declines-a-turn). W pozostałych trybach ponów próbę, a potem wypróbuj inny model, preset lub kartę postaci. |
| **A generation is already in progress for this chat** | Odpowiedź wciąż się generuje. Poczekaj albo kliknij **Stop** (zatrzymaj), a potem spróbuj ponownie. |
| **No connections are marked for the random pool** | Czat używa **Shuffle** (losowanie), ale w puli nie ma żadnego modelu. Wybierz **Add to Shuffle** (dodanie do losowania) w menu **⋯** modelu albo wybierz model dla czatu. Zobacz [Funkcja Shuffle](connections/organizing-connections.md#shuffle). |
| Każda wiadomość kończy się błędem sieci, a komputer łączy się z internetem tylko przez proxy | Wskaż to proxy aplikacji Marinara. Zobacz [Wychodzące proxy HTTP](CONFIGURATION.md#outbound-http-proxy). |

## Po aktualizacji

Problemy tuż po aktualizacji, najpierw w prostych słowach:

- Ekran jest pusty albo wygląda staro: zobacz [Pusty, nieodświeżony lub staro wyglądający ekran](#blank-stale-or-old-looking-screen) oraz [Pusta strona lub JavaScript zwracany jako HTML po aktualizacji](#blank-page-or-javascript-served-as-html-after-an-update).
- Czaty albo presety wyglądają na zniknięte: zobacz [Po aktualizacji wydaje się, że brakuje danych](#data-seems-missing-after-an-update). Dane prawie zawsze nadal są na dysku.
- Czaty wyglądają na puste po powrocie do starszej wersji: zobacz [Po przejściu na starszą wersję czaty nie pokazują wiadomości](#chats-show-no-messages-after-switching-to-an-older-version).

<a id="blank-stale-or-old-looking-screen"></a>

### Pusty, nieodświeżony lub staro wyglądający ekran

Serwer działa, ale przeglądarka pokazuje pustą stronę albo aplikacja po aktualizacji wygląda staro. Przeglądarka trzyma kopię aplikacji internetowej zapisaną w pamięci podręcznej.

1. Odśwież stronę z pominięciem pamięci podręcznej.
2. Jeśli to nie pomaga, otwórz **Settings → Advanced → Server & updates** (ustawienia, zaawansowane, serwer i aktualizacje) i kliknij **Refresh app** (odświeżenie aplikacji).

**Refresh app** wczytuje ponownie bieżącą wersję strony i zachowuje twoje dane. Zobacz [Odświeżenie aplikacji w przeglądarce](UPGRADING.md#refresh-the-app-in-your-browser).

<a id="blank-page-or-javascript-served-as-html-after-an-update"></a>

### Pusta strona lub JavaScript zwracany jako HTML po aktualizacji

Błąd taki jak "Failed to load module script" z typem `text/html` oznacza, że przeglądarka zażądała pliku JavaScript, którego brakuje w kompilacji. Usunięcie danych tego nie naprawi.

1. Zatrzymaj serwer.
2. Uruchom ponownie `start.bat`, `start.sh` lub `start-termux.sh`. Program uruchamiający przed startem odbudowuje niekompletne pliki klienta. Przy instalacji ręcznej najpierw wykonaj `pnpm build` w głównym folderze repozytorium.
3. Jeśli strona nadal jest pusta, odśwież ją z pominięciem pamięci podręcznej albo spróbuj w prywatnym oknie przeglądarki.

Jeśli nadal się nie udaje, zgłoś pełny URL pliku, którego nie udało się wczytać, status HTTP, Content-Type i pierwszy wiersz odpowiedzi, razem z wynikiem programu uruchamiającego.

<a id="data-seems-missing-after-an-update"></a>

### Po aktualizacji wydaje się, że brakuje danych

Nie usuwaj żadnych folderów z danymi. Marinara trzyma bieżące dane w folderze `storage` wewnątrz swojego folderu z danymi. Poszukaj folderu `storage` w `packages/server/data/` i w `data/`. Aplikacja desktopowa ma swój folder danych [w innym miejscu](data/where-data-is-stored.md#find-the-data-folder). Serwer wypisuje przy starcie foldery, które rozpoznał.

<a id="chats-show-no-messages-after-switching-to-an-older-version"></a>

### Po przejściu na starszą wersję czaty nie pokazują wiadomości

Nowsze wersje aplikacji Marinara przechowują rekordy każdego czatu (wiadomości, swipe'y, wspomnienia, obrazy) w osobnych plikach, dzięki czemu zapisywanie długich czatów jest szybsze. Starsze wersje nie potrafią odczytać takiego układu, więc czaty wyglądają na puste. Dane nadal są na dysku.

Marinara blokuje oczywiste obniżenia wersji. Program uruchamiający pomija automatyczną aktualizację, która zainstalowałaby niezgodną wersję, a aktualizator w aplikacji pokazuje błąd odsyłający tutaj.

Jeśli po aktualizacji wrócono do starszej wersji, przywróć kopię zapasową zrobioną przed tą aktualizacją. Zobacz [Powrót do starszej wersji](UPGRADING.md#downgrading-to-an-older-version), gdzie opisano też formaty przechowywania danych.

Poniższe polecenie działa tylko dla danych w formacie przechowywania niższym niż 8. Przekształca układ plików czatu:

1. Zatrzymaj serwer aplikacji Marinara.
2. W folderze aplikacji Marinara uruchom:

   ```bash
   node scripts/protect-launcher-data.mjs unshard
   ```

3. Przejdź na starszą wersję i uruchom ją.

Polecenie odtwarza układ pojedynczych plików z plików poszczególnych czatów. Niczego nie usuwa. Pliki poszczególnych czatów pozostają w folderach o nazwach `<table>.post-unshard-<timestamp>`, a wszystkie oryginały `.pre-shard` również zostają. Przy ponownej aktualizacji Marinara przekształci dane z powrotem.

W kontenerze Docker lub Podman dane znajdują się w wolumenie `marinara-data`. Zatrzymaj kontener, wykonaj poniższe polecenie, a potem uruchom starszy obraz:

```bash
docker compose run --rm marinara node scripts/protect-launcher-data.mjs unshard
```

## Problemy z instalacją i uruchamianiem

### Komputer: brak pamięci podczas sprawdzania typów klienta

Budowanie zatrzymuje się z komunikatem `The client type-check needs about 2.5 GiB of Node.js heap`. Limit w `NODE_OPTIONS` jest za mały, a budowanie zachowuje ustawiony przez ciebie limit. Zwiększ `--max-old-space-size` do 2560 lub więcej. Jeśli `NODE_OPTIONS` zawiera `--max-old-space-size-percentage`, zwiększ tę wartość, bo ma ona pierwszeństwo przed drugą opcją. Możesz też usunąć obie opcje. Potem ponownie uruchom program uruchamiający. Dane pozostają nienaruszone.

### Restart server nie uruchamia serwera ponownie

Uruchamiaj aplikację Marinara za pomocą `start.bat`, `start-local.bat`, `start.sh`, `start-termux.sh` lub `pnpm start`. Utrzymują one serwer pod kontrolą programu uruchamiającego i uruchamiają nowy proces, gdy stary się zakończy. Restart z aplikacji zamyka utrzymujące się połączenia po czterech sekundach i wymusza zakończenie po ośmiu. Wymuszone zakończenie może przerwać oczekujące zapisy. Procesy uruchomione bezpośrednio przez `node` i procesy obserwujące pliki w trybie deweloperskim nie są zastępowane: zatrzymaj je i uruchom ponownie samodzielnie. W środowisku Docker oficjalny obraz uruchamia nowy serwer w tym samym kontenerze. W systemie Windows naciśnij <kbd>Ctrl</kbd>+<kbd>C</kbd> w konsoli programu uruchamiającego i zaczekaj na **Shutdown complete** (zamykanie zakończone), zanim ją zamkniesz.

Nie uruchamiaj drugiego serwera z tym samym folderem z danymi, gdy pierwszy nadal działa. Najpierw zatrzymaj pozostały proces.

<a id="browser-opens-before-startup-finishes"></a>

### Przeglądarka otwiera się przed zakończeniem uruchamiania

Zaktualizuj aplikację i uruchom ją ponownie przez program uruchamiający. Otwiera on przeglądarkę dopiero wtedy, gdy serwer zgłosi gotowość. Jeśli start się nie powiedzie, żadna karta się nie otworzy, więc zachowaj błąd z terminala. Aby otwierać aplikację samodzielnie, ustaw `AUTO_OPEN_BROWSER=false`.

### Windows: błąd EPERM lub błąd podpisu corepack przy instalacji pnpm

pnpm to menedżer pakietów, którym Marinara instaluje swój kod. Komunikat `EPERM: operation not permitted` albo błąd podpisu corepack oznacza, że corepack nie mógł zapisać danych w folderze instalacji Node. Wypróbuj jedno z rozwiązań, a potem ponownie uruchom program uruchamiający:

1. Kliknij terminal prawym przyciskiem myszy, wybierz **Run as administrator** (uruchom jako administrator) i uruchom program uruchamiający.
2. Zainstaluj pnpm samodzielnie: `npm install -g pnpm@12.15.0`
3. W terminalu administratora zaktualizuj corepack: `npm install -g corepack`

### Błąd wersji pnpm albo `'pnpm' is not recognized`

Marinara używa pnpm 12.15.0. Program uruchamiający pobiera właściwą wersję za ciebie, a starszej, globalnej instalacji pnpm nie trzeba najpierw zastępować. Zaktualizuj aplikację Marinara (`git pull` w jej folderze, jeśli program uruchamiający tego nie potrafi), a potem ponownie uruchom program uruchamiający. Jeśli nadal się nie udaje, zainstaluj dokładną wersję i ponownie uruchom program uruchamiający:

```bash
npm install -g pnpm@12.15.0
```

### Linux: ERR_PNPM_ENAMETOOLONG podczas instalacji

Po starszej instalacji zostały długie ścieżki folderów. W folderze aplikacji Marinara uruchom:

```bash
rm -rf node_modules .pnpm .pnpm-store
```

Potem ponownie uruchom `./start.sh`. Przy instalacji ręcznej wykonaj `pnpm install`.

## Problemy z wbudowanym modelem

**Built-in model** (model wbudowany) działa na twoim komputerze bez klucza API. Niektóre komunikaty o błędach nazywają go sidecar. Konfigurację opisuje przewodnik [Konfiguracja modelu wbudowanego](connections/local-model.md).

- **Sidecar runtime install is disabled.** Na własnym komputerze ustaw `SIDECAR_RUNTIME_INSTALL_ENABLED=true` w pliku `.env`. Z innego urządzenia najpierw zapisz sekret administratora w **Settings → Advanced → Server & updates → Admin access**.
- **Pobieranie modelu albo konfiguracja zawodzi z innego urządzenia** (adres sieciowy lub kontener Docker). Również tu może być potrzebny sekret administratora. Na własnym komputerze nie jest wymagany.
- **Niezgodność rozmiaru lub sumy SHA-256** w dołączonym pliku llama.cpp, MLX albo uv. Marinara odrzuciła plik, zanim go użyła. Zaktualizuj albo zainstaluj ponownie aplikację Marinara i spróbuj jeszcze raz. Nie rozpakowuj, nie edytuj i nie omijaj tego pliku.

## Pamięć i podsumowania

### Funkcja Memory recall niczego nie przywołuje

**Przywoływanie pamięci** przeszukuje wcześniejsze wiadomości, które nie mieszczą się już w prompcie, i dodaje z powrotem te najbardziej pasujące. Dopóki cały czat mieści się w oknie kontekstu, nic nie dodaje. Zobacz [Co dodaje Memory recall](agents/memory.md#what-memory-recall-adds).

1. Otwórz **Chat settings → Memory recall** i sprawdź, czy przełącznik **Enable memory recall** (włączenie Memory recall) jest włączony.
2. Otwórz **Access memories for this chat** (dostęp do wspomnień tego czatu). W oknie **Memories for this chat** (wspomnienia tego czatu) sprawdź status każdego fragmentu.
3. **Waiting for vector** oznacza, że wspomnienie jest jeszcze przetwarzane. Poczekaj, a potem napisz kolejną wiadomość.
4. **Embedding unavailable** oznacza, że żadne źródło embeddingów nie działa. Skonfiguruj konto do embeddingów albo pozwól wczytać wbudowany model. Aby używać jednego źródła we wszystkich czatach, wybierz je dla zadania **Embeddings** (embeddingi) na karcie **Jobs** (zadania) panelu **Connections**.

Wspomnienie powstaje dopiero po co najmniej 5 nowych wiadomościach. Funkcja pokazuje tylko wspomnienia, które mocno pasują do nowej wiadomości, więc może nie zwrócić nic nawet wtedy, gdy wspomnienia istnieją.

<a id="advanced-memory-says-scenes-need-attention"></a>

### Advanced memory zgłasza sceny wymagające uwagi

Stale świecąca kropka na przycisku **Chat settings** albo powiadomienie o problemach wykrytych przez Advanced memory oznacza, że niektóre wspomnienia scen są niejasne, nieaktualne lub ich brakuje.

1. Otwórz **Chat settings → Memory recall** albo kliknij **Fix** (napraw) w powiadomieniu.
2. Kliknij **Fix**. Naprawia każdą scenę, którą da się naprawić modelem pomocniczym (Helper model), i nigdy nie zmienia podsumowań edytowanych przez ciebie.
3. Wybierz numer każdej sceny pod **need your review** (do twojego sprawdzenia), sprawdź jej tekst i postacie w **Access memories for this chat** i kliknij **Save correction** (zapisz poprawkę).

Jeśli **Fix** zatrzyma się z błędem, sprawdź konto modelu pomocniczego, a potem kliknij **Resume processing** (wznów przetwarzanie) albo ponownie **Fix**. Zobacz [Naprawianie problemów z pamięcią](agents/advanced-memory.md#fixing-memory-problems).

### Podsumowania nie powstają

Podsumowania wymagają działającego konta tekstowego.

- Tryb Roleplay: otwórz **Chat settings → Chat summary** i sprawdź, czy konto jest ustawione. Przyciskiem **Backfill summary** (uzupełnienie podsumowania) nadrobisz starszy czat.
- Tryb Conversation: otwórz **Automatic summarization** (automatyczne podsumowywanie) i przyciskiem **Backfill** (uzupełnienie) ponów nieudane dni.
- Jeśli czat wymaga zatwierdzania zapisów agenta, podsumowanie od AI czeka na twoje sprawdzenie.
- Podsumowanie, które ciągle zawodzi, na przykład przez błędny klucz API, jest ponawiane później. Napraw konto, a potem użyj przycisku **Backfill**.

## Problemy z agentami do pobrania

- **Sekcja Agent organizer nie ma dostępu do katalogu.** Zainstalowani agenci nadal działają offline. Sprawdź, czy komputer, na którym działa serwer, ma dostęp przez HTTPS do katalogu [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) w domenie `raw.githubusercontent.com`. Po przywróceniu połączenia kliknij **Try again** (ponów próbę) lub wybierz **Refresh catalog** (odśwież katalog).
- **Zainstalowana mapa lub rozmowa się nie pojawia.** Zamknij aplikację Marinara całkowicie i uruchom ją ponownie. Te pakiety pozostają w stanie **Restart required** (wymagany restart) aż do następnego uruchomienia. Gry do trybu Conversation aktywują się od razu. Jeśli instalacja się nie powiodła, odśwież katalog i sprawdź, czy gra jest oznaczona jako gotowa. Dodawanie gry w ustawieniach **Commands** (komendy) czatu jest potrzebne tylko po to, żeby postacie mogły same ją rozpocząć, a nie do jej ręcznej komendy slash.
- **Pierwsza migracja pakietów nie może się zakończyć.** Nie usuwaj folderu `data/capability-packages` ani danych czatów. Marinara ponowi migrację przy następnym uruchomieniu, a wybory w czatach pozostają zapisane.
- **Duży folder `data/capability-runtime-snapshots` lub `data/capability-packages/versions`.** Czyszczenie nie jest potrzebne. Marinara usuwa stare kopie przy uruchomieniu i zachowuje bieżącą oraz poprzednią wersję każdego agenta.
- **Pobierany pakiet zostaje odrzucony.** Suma kontrolna, lista plików, zakres wersji aplikacji Marinara albo ścieżki w archiwum nie zgadzają się z oficjalnym katalogiem. Zaktualizuj aplikację Marinara, odśwież katalog i spróbuj ponownie. Nie wypakowuj artefaktu ręcznie do folderu z danymi.
- **Aktualizacje.** Aktualizacje agentów nigdy nie instalują się przy starcie. Marinara najpierw pyta. **Not now** (nie teraz) zachowuje zainstalowaną wersję, a przycisk **Update** (aktualizacja) pozostaje dostępny w **Agents → Agent organizer** (agenci, organizowanie agentów). Nieudana aktualizacja zostawia zainstalowaną wersję na miejscu. Środowisko serwera, które nie przejdzie testu przy starcie, wraca do poprzedniej wersji.

## Problemy z panelem Card browser

Panel **Card browser** (przeglądarka kart) przeszukuje publiczne serwisy z postaciami. Otwórz go przyciskiem **Download** (pobranie) u góry panelu **Characters** (postacie) albo **Personas** (persony).

- **Serwis JannyAI pokazuje blokadę Cloudflare.** Odwiedź raz stronę JannyAI w tej samej przeglądarce, żeby przejść weryfikację, a potem spróbuj ponownie.
- **Logowanie do serwisu Pygmalion przestaje działać po restarcie.** Tak ma być. Te dane logowania żyją wyłącznie w pamięci serwera. Otwórz okno logowania i wklej token jeszcze raz.
- **Źródło CharacterTavern pokazuje komunikat zamiast wyników.** Tak ma być. Nowa strona tego serwisu nie udostępnia już połączenia, z którego korzystała Marinara. Pobierz kartę ze strony character-tavern.com i zaimportuj plik.

## Problemy z generowaniem multimediów

### Czyszczenie tła sprite'a nie radzi sobie ze złożoną sceną

Wygenerowane sprite'y zwykle korzystają z natywnej przezroczystości albo z jednolitego tła, które Marinara usuwa. Zdjęcie pokoju, szczegółowe otoczenie, mocne cienie albo kolory zbliżone do tła mogą wymagać opcjonalnego mechanizmu awaryjnego opartego na AI:

```bash
pnpm backgroundremover:install
```

Potem uruchom aplikację Marinara ponownie i kliknij **Reapply cleanup** (ponowne czyszczenie) w oknie generowania sprite'ów. Marinara najpierw próbuje wbudowanego czyszczenia, a model AI włącza tylko wtedy, gdy krawędź nie wygląda jednolicie. Jeśli instalacja się nie powiedzie:

- Sprawdź, czy jest zainstalowany Python w wersji od 3.9 do 3.11. Nowsze wersje mogą wymusić powolne kompilowanie natywne.
- Uruchom `pnpm backgroundremover:reinstall`.
- Aby na czas diagnozy pominąć mechanizm awaryjny AI, ustaw `SPRITE_BACKGROUND_REMOVAL_ENGINE=builtin` w pliku `.env`.

### Storyboardy w trybie Game mode lub Roleplay się nie pojawiają

Storyboardy zamieniają zakończoną narrację w obrazy klatek kluczowych i opcjonalne klipy. Zobacz [Przewodnik po agencie Storyboard](game/storyboard.md) i [Game mode: pierwsze kroki](game/getting-started.md).

- Zainstaluj agenta **Storyboard** z **Agents → Agent organizer**, a potem włącz dla czatu **Enable agents** (włączenie agentów) i **Enable storyboards** (włączenie storyboardów).
- Klatki kluczowe wymagają konta do generowania obrazów. Klipy wymagają dodatkowo konta wideo.
- Tryb Game mode, storyboardy automatyczne: otwórz **Chat settings → Agents → Storyboards** i sprawdź, czy **Automatic storyboard illustrations** jest włączone. Jeśli mają powstawać klipy, włącz **Automatic storyboard animations**.
- Ręczne wideo sceny: otwórz **Chat settings → Gallery** (ustawienia czatu, galeria), wygeneruj lub wgraj obraz, a potem użyj **Video** (wideo) albo **Animate illustration** (animuj ilustrację). Sprawdź zakładkę **Videos** (filmy).
- Tryb Roleplay: dodaj do czatu agenta **Storyboard**. Wybierz **Still images** (obrazy statyczne) albo **Animations** (animacje), ustaw **Messages per episode** (wiadomości na odcinek) i wybierz konto do generowania obrazów. Opcja **Manual only** (tylko ręcznie) uruchamia storyboard przyciskiem **Create storyboard** (utworzenie storyboardu) w sekcji **Gallery** w **Chat settings**.
- Jeśli własny prompt działa lepiej ze wszystkimi postaciami naraz, wyłącz **Use NovelAI character prompts**.
- Wolne usługi mogą przekroczyć limit czasu. Zwiększ `IMAGE_GEN_TIMEOUT_MS` lub `VIDEO_GEN_TIMEOUT_MS` w pliku `.env`, a potem uruchom aplikację Marinara ponownie.
- Jeśli widzisz `Outbound response exceeded 31457280 bytes`, odpowiedź usługi obrazów przekroczyła domyślny limit 30 MiB dla odpowiedzi, które Marinara wczytuje do pamięci. ComfyUI może osiągnąć ten limit, gdy zapisuje w pliku workflow lub obrazy referencyjne. Wyłącz metadane w ComfyUI albo zwiększ `IMAGE_GEN_MAX_RESPONSE_BYTES` w pliku `.env` i uruchom aplikację Marinara ponownie. O osobnych limitach dla obrazów 4K, które napływają strumieniowo z natywnego API Gemini, zobacz [Limity czasu i limity odpowiedzi z obrazem](CONFIGURATION.md#timeouts).

### Generowanie świata w trybie Game mode pokazuje błąd JSON

Jeśli model zwróci uszkodzony JSON (ustrukturyzowany tekst), Marinara otwiera okno takie jak **Repair game setup JSON** (naprawa JSON-a z ustawieniami gry), zamiast odrzucać turę.

1. Popraw w edytorze nawiasy, przecinki lub pola. Gdy tekst da się poprawnie odczytać, baner pokazuje **JSON is valid.**
2. Kliknij **Format** (formatuj), żeby uporządkować układ.
3. Kliknij **Apply repaired JSON** (zastosowanie naprawionego JSON), żeby użyć poprawionej treści bez ponownego generowania odpowiedzi.

## Głos, rozmowy i TTS

- **Postacie nie mówią podczas rozmowy.** Zadanie **Voice** (głos) nie ma modelu. Otwórz kartę **Jobs** (zadania) w **Connections**, kliknij **Voice** i wybierz model głosu. Następnie kliknij obok ikonę suwaków i wybierz głos. Postać bez głosu pojawia się wyłącznie jako tekst.
- **Mowa urywa się z komunikatem "No audio after N s".** Twój serwer głosu działa wolniej, niż Marinara na niego czeka. Lokalny serwer na laptopie często tak działa. `N` to twój obecny limit czasu. Zwiększ **Request timeout (seconds)** (limit czasu żądania w sekundach) pod **More** (więcej) w **Voice settings** (ustawienia głosu; ikona suwaków obok **Voice** na karcie **Jobs**) albo w oknie **Edit model** (edycja modelu) modelu audio wskazanego w komunikacie. Zobacz [Limit czasu żądania](media/tts-setup.md#request-timeout).
- **Mikrofon nie działa.** Zainstaluj agenta **Calls** z **Agents → Agent organizer**. Potem otwórz **Connections**, znajdź **Local speech model** (lokalny model mowy) na karcie **On this device** (na tym urządzeniu), wybierz model Whisper i kliknij **Download Whisper** (pobranie modelu Whisper). Firefox tego wymaga, bo nie ma wbudowanego w przeglądarkę rozpoznawania mowy. Odinstalowanie agenta Calls usuwa jego modele Whisper. Możesz też użyć własnego serwera: zobacz [Użyj własnego serwera zamiany mowy na tekst](conversation/calls.md#use-your-own-speech-to-text-server).
- **"This device can't run the local model for this."** (To urządzenie nie może uruchomić lokalnego modelu do tego zadania.) Android i komputery Mac z procesorem Intel nie mogą uruchomić małych modeli aplikacji Marinara Engine: jej własnego wyszukiwania, wbudowanych głosów, lokalnego modelu mowy i czytnika nastroju awatarów. Komunikat mówi, czego użyć zamiast nich, na przykład [własnego serwera zamiany mowy na tekst](conversation/calls.md#use-your-own-speech-to-text-server). Wersja Lite nie zawiera tych modeli, więc tam komunikat mówi, że wymagają pełnej instalacji.

### Logowanie do Spotify w agencie Music DJ zawodzi przy instalacji zdalnej lub sieciowej

Tryb Spotify w agencie Music DJ korzysta z OAuth, czyli przekazania logowania, w którym serwis Spotify odsyła cię na adres zwrotny (redirect URI). Spotify przyjmuje tylko adresy `https://` albo `http://127.0.0.1` i odrzuca zwykłe adresy IP w sieci.

- Przy adresie localhost edytor pokazuje adres zwrotny `127.0.0.1`. Zarejestruj go w serwisie Spotify.
- Przy dostępie przez HTTPS edytor pokazuje twój adres zwrotny HTTPS. Zarejestruj właśnie ten.
- Jeśli HTTPS kończy się wcześniej, na serwerze pośredniczącym, a host się nie zgadza, ustaw `SPOTIFY_REDIRECT_URI` w pliku `.env` na swój publiczny adres zwrotny.
- Przy instalacji sieciowej po zwykłym HTTP wyskakujące okno się nie wczyta, ale w jego pasku adresu jest poprawny kod. Skopiuj cały adres URL, rozwiń **Browser couldn't reach the callback?** (przeglądarka nie dotarła do adresu zwrotnego?) pod przyciskiem Connect i wklej go. Adres URL jest ważny przez 10 minut.

Najczystsze rozwiązanie to udostępnianie aplikacji Marinara przez HTTPS.

## Harmonogramy i czas

### Harmonogramy w trybie Conversation albo Noodle używają złej strefy czasowej lub pokazują `Etc/Unknown`

W przypadku harmonogramów w trybie Conversation wybierz **Schedule timezone** (strefa czasowa harmonogramu) w ustawieniach czatu (Chat settings) w trybie Conversation albo w edytorze harmonogramu postaci. **Use device** (użyj ustawień urządzenia) przywraca ustawienie domyślne.

W przypadku Noodle i innych zadań serwera usuń z pliku `.env` pustą linię `TZ=` i uruchom aplikację Marinara ponownie, żeby używała strefy czasowej hosta. Aby ustawić strefę samodzielnie, użyj nazwy IANA, na przykład `TZ=Europe/Warsaw`.

## Pamięć masowa i dane

### Przy uruchamianiu pojawia się informacja, że inny proces może używać folderu z danymi

Tylko jeden serwer może zapisywać w lokalnym folderze z danymi. Jeśli przy uruchamianiu pojawi się komunikat **Another Marinara Engine process ... may be using** wskazujący ten folder, zamknij drugi proces aplikacji Marinara i uruchom ją ponownie.

Po awarii albo przeniesieniu wolumenu Docker uruchamianie może zgłosić **The storage writer lease ... is incomplete or invalid** albo wskazać proces, który już nie istnieje.

1. Upewnij się, że wszystkie procesy i kontenery aplikacji Marinara korzystające z tego folderu z danymi są zatrzymane.
2. Usuń wyłącznie folder `.writer-lease` wskazany w błędzie.
3. Uruchom aplikację Marinara ponownie. Nie usuwaj folderu `storage` ani żadnych plików tabel.

Marinara samodzielnie usuwa dzierżawę pozostawioną przez proces, który uległ awarii, w systemach Linux i Android, w kontenerach oraz w systemie Windows, gdy folder z danymi leży na lokalnym dysku. Ręczny krok to rozwiązanie awaryjne dla sieciowej lub współdzielonej pamięci masowej, dysków wymiennych oraz (w systemie Windows) komputera, którego nazwę zmieniono po awarii.

<a id="cannot-access-a-network-or-external-folder"></a>

### Brak dostępu do folderu sieciowego lub zewnętrznego

Marinara trzyma twoje dane wyłącznie w swoim folderze z danymi, a import folderu SillyTavern czyta tylko z folderów, na które pozwala serwer. Udział sieciowy (folder udostępniony w sieci) albo inny dysk działa, jeśli skonfigurujesz go na jeden z tych sposobów:

- **Twoje dane są w udziale sieciowym.** Ustaw `DATA_DIR` w pliku `.env` na folder w tym udziale, a potem uruchom aplikację Marinara ponownie. Zobacz [Przechowywanie danych](CONFIGURATION.md#storage). Aplikacja desktopowa ignoruje `DATA_DIR` w pliku `.env` i ma [własny sposób przenoszenia folderu](installation/desktop-app.md#move-the-data-folder). Przenieś cały folder z danymi: jeśli tylko jeden folder w jego wnętrzu, na przykład `avatars` albo `backgrounds`, zastąpisz dowiązaniem do innego dysku, jego obrazy się nie wczytają, a Marinara odpowie na nie komunikatem **Not found**.
- **Importujesz folder SillyTavern z udziału sieciowego.** Wpisana ścieżka musi leżeć wewnątrz folderu domowego użytkownika, który uruchamia serwer, inaczej pojawi się komunikat **Marinara can only read folders inside your home folder**. Na komputerze, na którym działa serwer, kliknij zamiast tego **Browse** (przeglądaj) i wskaż folder. Możesz też dodać folder do `IMPORT_ALLOWED_ROOTS` w pliku `.env`, oddzielając kolejne foldery przecinkami, i uruchomić aplikację Marinara ponownie. Gdy to ustawienie jest ustawione, dozwolone są tylko jego foldery, nawet dla folderu wskazanego w oknie, więc jeśli nadal importujesz z folderu domowego, dodaj także jego.
- **Przeglądarka folderów w aplikacji otwiera twój folder domowy.** Pokazuje tylko foldery wewnątrz folderu domowego, niezależnie od `IMPORT_ALLOWED_ROOTS`. Dowiązanie w folderze domowym, które prowadzi poza niego, liczy się jako leżące poza folderem domowym. Jeśli udział leży poza nim, dodaj jego folder do `IMPORT_ALLOWED_ROOTS`, uruchom aplikację Marinara ponownie, a potem wpisz jego ścieżkę w polu **SillyTavern folder path** (ścieżka folderu SillyTavern).
- **Udział sieciowy jest odłączony.** Podłącz go ponownie, zanim uruchomisz aplikację Marinara, a potem spróbuj jeszcze raz.

### Kopia zapasowa lub eksport zwraca błąd 403

Sesje na tym samym komputerze mogą tworzyć kopie zapasowe bez sekretu administratora. Żądania z innego urządzenia, spod adresu sieciowego, z kontenera Docker albo przez proxy lub tunel na tym samym komputerze go wymagają. Utwórz go w **Settings → Advanced → Server & updates → Admin access** na komputerze, na którym działa serwer, albo ustaw `ADMIN_SECRET` na serwerze, a potem zapisz tę samą wartość w **Admin access** na drugim urządzeniu. Jeśli sekret ma być wymagany także na pętli zwrotnej, ustaw `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true`. Przy `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false` przekazywani goście korzystają z lokalnego pominięcia. Przy publicznym proxy lub tunelu zostaw to zabezpieczenie włączone.

### Import zgłasza, że plik nie jest czytelnym archiwum ZIP

Marinara odczytuje karty `.charx`, pakiety `.marinara`, pakiety agentów i własne repozytoria agentów jako archiwa ZIP. Archiwum uszkodzone albo takie, którego zawartość nie zgadza się z jego listą plików, odrzuca z komunikatem **The file is not a readable ZIP archive** (albo **Could not read .marinara package**). Zwykle przyczyną jest niepełne pobranie: pobierz plik ponownie. Jeśli archiwum przygotowujesz samodzielnie, utwórz je jeszcze raz opcją kompresji w systemie, narzędziem `zip` albo 7-Zip.

**Package contains too many files** oznacza, że pakiet agenta lub repozytorium zawiera więcej niż 8 192 pliki. **.marinara package has too many entries** oznacza, że pakiet `.marinara` zawiera więcej niż 8 elementów. Usuń nadmiarowe pliki i spróbuj ponownie.

<a id="desktop-app-problems"></a>

## Problemy z aplikacją desktopową

Ta sekcja dotyczy [aplikacji desktopowej](installation/desktop-app.md). Jej komunikaty błędów podają plik dziennika, `logs/server.log` w folderze danych. Zanim go udostępnisz, usuń z niego prywatne treści.

| Komunikat lub objaw | Rozwiązanie |
| --- | --- |
| **Marinara Engine could not start** (Nie udało się uruchomić aplikacji Marinara Engine), a port jest już zajęty | Działa inna aplikacja Marinara. Zamknij ją. Możesz też ustawić inny numer w `PORT` w pliku `.env`, który podaje komunikat. |
| **Marinara Engine cannot copy this data** (Aplikacja Marinara Engine nie może skopiować tych danych) | Komunikat podaje przyczynę. Najczęściej wcześniejsza aplikacja Marinara nadal działa. Zamknij ją, a potem spróbuj ponownie. |
| **Marinara Engine cannot find its data folder** (Aplikacja Marinara Engine nie może znaleźć swojego folderu danych) | Podłącz dysk, na którym jest ten folder, a potem kliknij **Try again** (Spróbuj ponownie). Jeśli folder został przeniesiony, kliknij **Wybierz jego obecną lokalizację**. |
| **Marinara Engine was not updated** (Aplikacja Marinara Engine nie została zaktualizowana) | Komunikat podaje przyczynę. Nadal masz poprzednią wersję i nic się w niej nie zmieniło. |
| **The newest release has no update file for this app** (Najnowsze wydanie nie ma pliku aktualizacji dla tej aplikacji) | W wydaniu nie ma jeszcze pliku dla twojego systemu. Spróbuj ponownie później. |
| Telefon nie może otworzyć aplikacji Marinara | Aplikacja odpowiada na początku tylko własnemu komputerowi. Zobacz [Dostęp dla innych urządzeń](installation/desktop-app.md#let-other-devices-connect). |
| Okno jest zamknięte, a w zasobniku nie ma ikony | Uruchom aplikację jeszcze raz. Okno wróci. |
| Po użyciu przycisku mikrofonu pojawia się błąd | Zamiana mowy na tekst nie działa w oknie aplikacji. Wybierz **Open in browser** (Otwórz w przeglądarce) w menu ikony w zasobniku i dyktuj tam. |

> **Ostrzeżenie:** **Use the default folder** (Użyj domyślnego folderu) w komunikacie o folderze danych uruchamia aplikację z tym, co jest w domyślnym folderze, a może nie być w nim nic. Aplikacja przestaje wtedy używać drugiego folderu.

<a id="android-app-problems"></a>

## Problemy z aplikacją na system Android

Ta sekcja dotyczy [aplikacji na system Android](installation/android-app.md), `marinara-engine-android-app.apk`. Aplikację Marinara w środowisku Termux opisuje sekcja [Problemy ze środowiskiem Termux](#termux-problems).

| Komunikat lub objaw | Rozwiązanie |
| --- | --- |
| Nie ma przycisku **Start Marinara Engine** (uruchomienie aplikacji Marinara Engine), a ekran prosi o aktualizację Android System WebView lub Chrome | Zaktualizuj w Google Play aplikację wymienioną na ekranie, a potem otwórz Marinara Engine ponownie. Do tego czasu możesz się połączyć z aplikacją Marinara na innym urządzeniu. |
| **This phone's storage is full.** (Pamięć tego telefonu jest pełna.) | Zwolnij trochę miejsca, a potem dotknij **Try again**. |
| **Marinara Engine stopped three times in a row** (Marinara Engine zatrzymała się trzy razy z rzędu) | Telefonowi brakuje pamięci. Zamknij inne aplikacje, a potem dotknij **Try again**. |
| **Nothing answered there.** (Nic tam nie odpowiedziało.) | Sprawdź, czy Marinara działa na drugim urządzeniu, czy wpuszcza ono inne urządzenia i czy telefon jest w tej samej sieci. |
| **Android keeps the app off your network.** (Android nie wpuszcza aplikacji do twojej sieci.) | Dotknij **Open the app's settings** (otwórz ustawienia aplikacji). W uprawnieniach zezwól na **Nearby devices** (urządzenia w pobliżu). Potem dotknij **Try again**. |
| **This phone does not trust the Engine's certificate.** (Ten telefon nie ufa certyfikatowi serwera.) | Użyj certyfikatu od zaufanego urzędu albo adresu `http://` w sieci domowej. |
| Odpowiedź urywa się po wyjściu z aplikacji | Zobacz [Wychodzenie z aplikacji w trakcie odpowiedzi](installation/android-app.md#leave-the-app-during-a-reply). |
| Strona logowania Google się nie otwiera, gdy logujesz się przez proxy logowania | Google pokazuje tę stronę tylko w przeglądarce. Wybierz inny sposób logowania albo użyj własnego logowania aplikacji Marinara. |
| Plik JSON jest za duży, żeby go zaimportować | W aplikacji Marinara, z której pochodzi, użyj **Download backup** (pobranie kopii zapasowej), a potem zaimportuj ten plik ZIP. |
| `Import failed: ENOSPC: no space left on device` | Import potrzebuje wolnego miejsca równego około dwukrotności rozmiaru pliku. Zwolnij trochę miejsca, a potem zaimportuj ponownie. |

<a id="iphone-and-ipad-app-problems"></a>

## Problemy z aplikacją na iPhone'a i iPada

Ta sekcja dotyczy [aplikacji na iPhone'a i iPada](installation/iphone-app.md). Jeśli otwierasz aplikację Marinara w przeglądarce Safari lub z ikony na ekranie początkowym, zobacz [Przewodnik po PWA na iOS / iPadOS](installation/ios-pwa.md).

| Komunikat lub objaw | Rozwiązanie |
| --- | --- |
| Nie ma przycisku **Start Marinara Engine** (uruchomienie aplikacji Marinara Engine), a ekran prosi o aktualizację systemu iOS lub iPadOS | Zaktualizuj system w ustawieniach urządzenia w **General → Software Update** (Ogólne → Uaktualnienia), a potem otwórz Marinara Engine ponownie. Do tego czasu możesz się połączyć z aplikacją Marinara na innym urządzeniu. |
| **This phone's storage is full.** (Pamięć tego telefonu jest pełna.) | Zwolnij trochę miejsca, a potem dotknij **Try again** (spróbuj ponownie). |
| **Marinara Engine stopped three times in a row** (Marinara Engine zatrzymała się trzy razy z rzędu) | Urządzeniu brakuje pamięci. Zamknij inne aplikacje, a potem dotknij **Try again**. |
| **Nothing answered there.** (Nic tam nie odpowiedziało.) | Sprawdź, czy Marinara działa na drugim urządzeniu, czy wpuszcza ono inne urządzenia i czy twój iPhone lub iPad jest w tej samej sieci. |
| **This phone does not let the app reach your network.** (Ten telefon nie wpuszcza aplikacji do twojej sieci.) | W ustawieniach urządzenia otwórz **Privacy & Security → Local Network** (Prywatność i ochrona → Sieć lokalna) i włącz Marinara Engine. Potem dotknij w aplikacji **Try again**. |
| **This phone opens http:// only on your own network** (Ten telefon otwiera http:// tylko w twojej własnej sieci) | Użyj adresu IP, nazwy bez kropek albo nazwy z końcówką `.local`. Przy każdym innym adresie użyj `https://`. |
| **This phone does not trust the Engine's certificate.** (Ten telefon nie ufa certyfikatowi serwera.) | Użyj certyfikatu od zaufanego urzędu albo adresu `http://` w sieci domowej. |
| **This phone keeps the app off the camera.** (Ten telefon nie daje aplikacji dostępu do aparatu.) | Dotknij **Open the app's settings** (otwórz ustawienia aplikacji) i włącz aparat albo wpisz adres. |
| Odpowiedź urywa się po wyjściu z aplikacji | Zobacz [Wychodzenie z aplikacji w trakcie odpowiedzi](installation/iphone-app.md#leave-the-app-during-a-reply). |
| Strona logowania Google się nie otwiera, gdy logujesz się przez proxy logowania | Google pokazuje tę stronę tylko w przeglądarce. Wybierz inny sposób logowania albo użyj własnego logowania aplikacji Marinara. |
| **Some API keys are needed again** (Niektóre klucze API są znowu potrzebne) | Twoje dane pochodzą z innego urządzenia i przyszły bez klucza, który odblokowuje klucze API. Wpisz każdy klucz ponownie w **Connections** (Połączenia). |
| Przy agencie widać "Not downloaded on this device. Get it again to use it." | Pobierz agenta ponownie w sekcji **Agent organizer** (organizowanie agentów). Jego dane nadal tam są. |
| Plik JSON jest za duży, żeby go zaimportować | W aplikacji Marinara, z której pochodzi, użyj **Download backup** (pobranie kopii zapasowej), a potem zaimportuj ten plik ZIP. |
| `Import failed: ENOSPC: no space left on device` | Import potrzebuje więcej wolnego miejsca, niż zajmuje plik. Zwolnij trochę miejsca, a potem zaimportuj ponownie. |

<a id="android-problems"></a>

<a id="termux-problems"></a>

## Problemy ze środowiskiem Termux

Ta sekcja dotyczy aplikacji Marinara w środowisku Termux, z plikiem APK dla środowiska Termux, `marinara-engine-android.apk`, albo bez niego. "Aplikacja" oznacza tu aplikację z tego pliku APK. Aplikację na system Android, która nie potrzebuje środowiska Termux, opisuje sekcja [Problemy z aplikacją na system Android](#android-app-problems).

<a id="android-app-stuck-on-connecting-or-waiting-for-server"></a><a id="aplikacja-na-system-android-stoi-na-connecting-albo-waiting-for-server"></a>

### Aplikacja z pliku APK dla środowiska Termux stoi na Connecting albo Waiting for Server

Aplikacja z pliku APK dla środowiska Termux to niewielka nakładka na środowisko Termux, linuksową aplikację terminala dla systemu Android, w której działa właściwy serwer aplikacji Marinara.

1. Dotknij **Install / Start Marinara**.
2. Jeśli system Android prosi o instalację aplikacji Termux, zatwierdź kolejne pytania.
3. Jeśli system Android prosi o zgodę na uruchamianie poleceń w aplikacji Termux, udziel jej.
4. Poczekaj, aż program uruchamiający wystartuje serwer, a potem wróć do aplikacji.

Aplikacja tworzy własne prywatne poświadczenie localhost i loguje się automatycznie. Nigdy nie wklejasz żadnego sekretu. Nie dodawaj `null`, `http://null` ani sekretu APK do `CSRF_TRUSTED_ORIGINS`.

Sprawdź też, czy aplikacja i Termux używają tego samego portu. Domyślnie jest to `7860`. Jeśli aplikację zbudowano z innym portem, ustaw pasujący `PORT` w pliku `.env` środowiska Termux.

<a id="android-localhost-opens-the-login-page-or-returns-401503"></a>

### Android localhost otwiera stronę logowania albo zwraca 401/503

Instalacje środowiska Termux zarządzane przez plik APK chronią localhost prywatnym sekretem osobnym dla każdej instalacji, a aplikacja loguje się automatycznie. Jeśli strona logowania pojawia się wewnątrz aplikacji, zainstaluj [najnowszy plik APK dla środowiska Termux](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk), ponownie dotknij **Install / Start Marinara** i wróć, gdy Termux skończy pracę.

Błąd wymieniający źródło `null` oznacza starszą parę APK i serwera. Edycja `.env` tego nie naprawi. Zaktualizuj plik APK i aplikację Marinara.

Żeby otworzyć przeglądarkę na tym samym telefonie, dotknij **Open in browser** (otwórz w przeglądarce) na ekranie uruchamiania Android, a potem **Retry connection** (ponów połączenie). Po restarcie serwera albo wygaśnięciu sesji otwórz ją ponownie w ten sam sposób. Aby wrócić na ekran uruchamiania, użyj **Settings → General → App behavior → Open Android launcher (app or browser)** (ustawienia, ogólne, zachowanie aplikacji, otwórz ekran uruchamiania Android: aplikacja lub przeglądarka).

Starsze pliki APK logują się pod `/android-login` wartością z `cat ~/.marinara-engine/android-secret`. Odnośnik dla przeglądarki działa tylko raz i wygasa po minucie, więc otwórz nowy z ekranu uruchamiania.

- **401:** wklejony sekret albo wezwanie uwierzytelniające zostało odrzucone. Odśwież `/android-login` i wklej bieżącą wartość.
- **503:** serwer dostał sekret w złym formacie. Uruchom ponownie za pomocą `./start-termux.sh`. Jeśli program uruchamiający zgłosi, że jego plik sekretu jest nieprawidłowy albo pusty, dotknij **Install / Start Marinara** w aplikacji, żeby utworzyć go ponownie.

Lokalne polecenie `mari` automatycznie odczytuje ten sam plik. Nie umieszczaj sekretu na zrzutach ekranu ani w zgłoszeniach problemów.

### Termux: CANNOT LINK EXECUTABLE "node"

Środowisko Termux wypisuje `CANNOT LINK EXECUTABLE "node"` razem z `cannot locate symbol` lub `library ... not found`. Node.js zaktualizowano bez reszty pakietów środowiska Termux. Aplikacja z pliku APK dla środowiska Termux, `marinara-engine-android.apk`, może się wtedy zatrzymać z komunikatem **Could not verify that this Marinara Android build can safely read your stored data**. Przyczyną nie są twoje dane, a ponowna instalacja pliku APK tego nie naprawi.

1. W środowisku Termux uruchom:

   ```bash
   pkg upgrade -y
   ```

2. Dotknij **Install / Start Marinara** (instalacja i uruchomienie) w aplikacji z pliku APK dla środowiska Termux. Przy instalacji ręcznej uruchom `cd "$HOME/Marinara-Engine" && ./start-termux.sh`.

Jeśli aktualizacja zapyta, czy zachować plik konfiguracyjny, naciśnij Enter, żeby zachować obecny. Aktualne programy uruchamiające i aplikacje z plików APK dla środowiska Termux same przeprowadzają tę aktualizację.

### Termux: brak pamięci podczas budowania klienta

Vite zatrzymuje się z `Reached heap limit` lub `JavaScript heap out of memory`. Zaktualizuj aplikację, a potem ponownie uruchom `./start-termux.sh`. Budowanie klienta korzysta z własnej sterty 1536 MiB, ograniczonej do połowy pamięci RAM urządzenia, ale nigdy mniejszej niż 1280 MiB. Ustawiony przez ciebie limit sterty w `NODE_OPTIONS` ma pierwszeństwo, więc usuń stare ograniczenie 1024 MiB. Przed ponowną próbą zamknij inne aplikacje. Na telefonach z mniej niż około 3 GB RAM nadal może zabraknąć pamięci. Nie usuwaj czatów ani profilu, aby naprawić błąd budowania.

### Termux: brak pliku klienta gościa w trybie wieloosobowym

Uruchamianie zgłasza brak pliku `packages/client/dist/multiplayer/guest.js`. Zaktualizuj aplikację Marinara i ponownie uruchom `./start-termux.sh`, który wykonuje pełne budowanie klienta. Nie musisz włączać trybu wieloosobowego.

### Termux: serwer zatrzymuje się po otwarciu aplikacji Marinara albo Sharp nie może się załadować

Sharp to biblioteka obrazów, której Marinara używa do tworzenia miniatur i sprite'ów. W systemie Android działa przez zapasowy mechanizm oparty na WebAssembly. Zaktualizuj aplikację Marinara i pozwól programowi uruchamiającemu ponownie zainstalować zależności. Jeśli serwer zatrzymuje się, zanim zdążysz przeprowadzić aktualizację, napraw instalację ręcznie w środowisku Termux:

```bash
cd ~/Marinara-Engine
rm -f node_modules/.modules.yaml
SHARP_IGNORE_GLOBAL_LIBVIPS=1 pnpm --config.trustPolicy=off --config.confirmModulesPurge=false install --frozen-lockfile --prefer-offline
./start-termux.sh
```

Czaty i ustawienia pozostają nienaruszone. Jeśli Sharp nadal nie może się załadować, Marinara działa dalej z wyłączonym przetwarzaniem obrazów. Istniejące miniatury nadal się wyświetlają, zamiast nowych pojawia się obraz w pełnym rozmiarze, a generowanie sprite'ów i wbudowane usuwanie tła są niedostępne. Nie zastępuj biblioteki Sharp inną wersją. Zachowaj pełny komunikat błędu do zgłoszenia.

### Aktualizacja w systemie Android zatrzymuje się z kodem wyjścia 134

Systemowi Android zabrakło pamięci na którymś kroku budowania. Ponownie uruchom program uruchamiający:

```bash
./start-termux.sh
```

Jeśli znowu się zatrzyma, zamknij inne aplikacje, otwórz Termux ponownie i spróbuj jeszcze raz.

### Termux zamyka się albo uruchamia ponownie podczas działania aplikacji Marinara

Program uruchamiający prosi o blokadę uśpienia na czas działania serwera i zapisuje każdą sesję w `~/.marinara-engine/logs/`. Po nieoczekiwanym restarcie dołącz do zgłoszenia najnowszy plik `server-*.log`. Jeśli kończy się on bez błędu aplikacji Marinara lub Node, najprawdopodobniej to system Android albo producent telefonu zakończył Termux.

W ustawieniach systemu Android zezwól aplikacji Termux na działanie w tle i wyłącz dla niej optymalizację baterii. Polecenia `termux-wake-lock` i `termux-wake-unlock` są częścią standardowej instalacji Termux. Te ustawienia nie zapobiegną każdemu zamknięciu procesu przez oprogramowanie producenta.

### Aplikacja Marinara przestaje odpowiadać, dopóki Termux nie jest na pierwszym planie

Czaty zawieszają się na komunikacie "Opening chat...", aplikacja zgłasza **Server unreachable** (serwer nieosiągalny), kopia z sekcji Support diagnostics pokazuje przy polach serwera **Unreachable (request timed out)** (nieosiągalny, przekroczono limit czasu żądania), a wszystko wraca do działania w chwili otwarcia Termux. Mechanizm zamrażania aplikacji w pamięci podręcznej w systemie Android wstrzymał proces Termux. Telefon przyjmuje połączenie, ale zamrożony serwer nigdy nie odpowiada. Blokada uśpienia temu nie zapobiega. W logu sesji zamiast błędu widać lukę w znacznikach czasu obejmującą okres zamrożenia.

Wyłącz dla aplikacji Termux optymalizację baterii, zezwól jej na działanie w tle, zablokuj Termux na ekranie ostatnich aplikacji, jeśli telefon to obsługuje, i zostaw widoczne powiadomienie Termux. Jeśli zamrożenia się powtarzają, trzymaj Termux na pierwszym planie albo włączony ekran przez cały czas korzystania z aplikacji Marinara.

### Podczas aktualizacji w systemie Android kończy się miejsce przy instalacji zależności

Duże tymczasowe zużycie miejsca podczas aktualizacji zwykle wynika z magazynu zależności pnpm po kilku wydaniach lub przerwanej ponownej instalacji. Program uruchamiający usuwa stare pakiety, a aktualizacje w aplikacji instalują tylko pakiety dla systemu Android. Jeśli urządzenie nadal jest pełne, zwolnij miejsce i spróbuj ponownie:

```bash
cd Marinara-Engine
git pull --ff-only
pnpm store prune
./start-termux.sh
```

Nie usuwaj folderów `data` ani `storage`, bo zawierają czaty i ustawienia. Jeśli proces nadal się zatrzymuje, zapisz wiersze od `Installing dependencies` i podaj w zgłoszeniu ilość wolnego miejsca oraz pamięci telefonu.

### Aktualizacja w aplikacji zawodzi przy przełączaniu między Stable i Staging w systemie Android

Zmiana kanału wymusza niemal pełną reinstalację zależności, co na pamięci w środowisku Termux trwa długo. Aktualizator w aplikacji daje każdemu krokowi więcej czasu. Jeśli aktualizacja mimo to zawodzi, błąd nazywa krok, który się nie powiódł, i pokazuje końcówkę jego wyniku. Prawdziwy błąd zależności albo pliku blokady pojawia się właśnie tam. Możesz też zaktualizować aplikację ręcznie w środowisku Termux poleceniem ze wskazówki w komunikacie błędu albo najpierw zwolnić miejsce:

```bash
cd Marinara-Engine
pnpm store prune
./start-termux.sh
```

## Problemy z kontenerem Docker

Jeśli rozszerzenie serwerowe zgłasza brak obsługiwanej piaskownicy w kontenerze, zobacz [Rozszerzenie serwerowe zgłasza brak obsługiwanej piaskownicy](#a-server-extension-says-no-supported-sandbox-is-available).

### Odmowa uprawnień do zamontowanego wolumenu w kontenerze

- Wolumen nazwany po aktualizacji: uruchom `docker compose pull && docker compose up -d`. Oficjalny obraz naprawia prawa własności przy starcie.
- Montowanie folderu hosta (bind mount): nadaj folderowi hosta prawo zapisu dla użytkownika i grupy o identyfikatorze `1000` albo użyj wolumenu nazwanego.
- Systemy z SELinux, takie jak Fedora czy RHEL: dodaj do montowania wolumenu przyrostek `:Z`.

### Kontener Lite przestaje działać na Raspberry Pi 4

Jeśli obraz lite restartuje się przy każdym żądaniu do AI na Raspberry Pi 4 albo podobnym urządzeniu ARM, sprawdź kod wyjścia. Kod 132 lub SIGILL (procesor trafił na instrukcję, której nie potrafi wykonać) wskazuje na znany problem po stronie źródła w kompilacji Node w obrazie lite na części układów ARM. Na tym urządzeniu używaj zwykłego obrazu.

## Problemy z rozszerzeniami

### W sekcji Addons brakuje External extensions

Sekcja pozostaje ukryta, dopóki nie włączysz obu poniższych ustawień.

1. Ustaw `ENABLE_EXTERNAL_EXTENSIONS=true` w pliku `.env` hosta.
2. Odczekaj chwilę, potem otwórz **Settings → Advanced → Danger zone** (ustawienia, zaawansowane, strefa zagrożenia), przewiń poniżej opcji usuwania danych i włącz **Allow third-party extension imports** (zezwolenie na import rozszerzeń od osób trzecich).

Jeśli przełącznik jest nieaktywny, flaga hosta nadal ma wartość false albo aplikacja nie zauważyła jeszcze zmiany. Upewnij się, że edytowany plik `.env` jest tym aktywnym, opisanym w przewodniku [Konfiguracja serwera](CONFIGURATION.md). W kontenerze Docker jest to zwykle `/app/data/.env`.

Gdy Marinara działa na telefonie lub tablecie w [aplikacji na system Android](installation/android-app.md) albo w [aplikacji na iPhone'a i iPada](installation/iphone-app.md), przełącznik jest zawsze nieaktywny, a sekcja **External extensions** zamiast przycisków importu pokazuje komunikat. Żeby używać rozszerzeń od innych osób, otwórz **Settings → Advanced → Engine in this app** (ustawienia, zaawansowane, Marinara Engine w tej aplikacji), dotknij **Connect to another device** (połączenie z innym urządzeniem) i połącz się z aplikacją Marinara na komputerze.

Gdy którekolwiek z tych ustawień jest wyłączone, wpisy rozszerzeń zewnętrznych się nie pojawiają i nie mogą działać. Ponowne włączenie ustawień nie włącza rozszerzeń z powrotem.

### Zaimportowane rozszerzenie przeglądarki jest widoczne, ale nie działa

Otwórz je w **Settings → Addons → External extensions** (ustawienia, dodatki, rozszerzenia zewnętrzne) i przeczytaj pole **Requested access** (żądany zakres dostępu). Starsze pakiety `marinara.extension` v1 bez deklaracji uprawnień pokazują **Full page access** (pełny dostęp do strony). Zatwierdź wyłącznie ten dokładny skrót, który sprawdzono i któremu ufasz.

Pakiet ponownie wyeksportowany z pustą listą uprawnień jest traktowany jak bezpieczne rozszerzenie w piaskownicy, a kod, który potrzebuje struktury strony (DOM), nie zadziała. Dodaj `full_page_access` do jego manifestu tylko wtedy, gdy akceptujesz, że kod uzyska dostęp do całej strony, pamięci przeglądarki, sieciowych API i twojej sesji.

Po wyłączeniu rozszerzenia z pełnym dostępem do strony odśwież aplikację Marinara, jeśli pozostał element paska narzędzi, nakładka albo nasłuch zdarzeń. Sprzątanie odbywa się w miarę możliwości, bo kod strony może wywołać skutki uboczne, których Marinara nie śledzi.

<a id="a-server-extension-says-no-supported-sandbox-is-available"></a>

### Rozszerzenie Server extension zgłasza brak obsługiwanej piaskownicy

Rozszerzenia Server extensions i surowe polecenia powłoki Professor Mari działają wyłącznie z mechanizmem Seatbelt w systemie macOS albo Bubblewrap w systemie Linux. Na natywnym hoście z systemem Linux zainstaluj `bwrap` i uruchom aplikację Marinara ponownie. Oficjalny obraz Docker zawiera Bubblewrap, ale domyślny kontener nie może tworzyć jego zagnieżdżonych przestrzeni nazw, więc Marinara pozostawia te funkcje wyłączone.

Jeśli akceptujesz szersze uprawnienia kontenera, zapisz poniższy plik jako `docker-compose.override.yml` obok `docker-compose.yml`, a potem utwórz kontener ponownie:

```yaml
services:
  marinara:
    environment:
      MARINARA_DOCKER_USER: root
    cap_add:
      - SYS_ADMIN
    security_opt:
      - apparmor=unconfined
```

> **Ostrzeżenie:** Uruchamianie serwera jako root z `SYS_ADMIN` i bez profilu AppArmor to szerokie podniesienie uprawnień. Nie włączaj tego tylko po to, by ukryć ten komunikat.

Domyślny profil seccomp platformy Docker dostosowuje się do dodanych uprawnień, więc w aktualnych wersjach platformy Docker ustawienie `seccomp=unconfined` nie powinno być potrzebne.

Systemy Windows, Android i inne nieobsługiwane hosty odmawiają uruchamiania rozszerzeń Server extension. Rozszerzenia Browser extensions nadal działają w swojej piaskownicy.

<a id="multiplayer-connection-or-turn-problems"></a>

## Problemy z połączeniem lub turami wieloosobowymi

| Objaw | Rozwiązanie |
| --- | --- |
| Opcje są niedostępne | Ustaw `MULTIPLAYER_ENABLED=true` w pliku `.env` u każdego gracza, uruchom ponownie aplikację Marinara i wybierz **Enable multiplayer** (włącz tryb wieloosobowy). Plik APK dla środowiska Termux nie pozwala dołączyć jako gość, a Marinara działająca na samym telefonie nie ma trybu wieloosobowego. |
| Nie można utworzyć pokoju | Sprawdź obie ścieżki do plików certyfikatu i klucza w pliku `.env` gospodarza. Wybierz wolny port pokoju, np. `7861`. Zobacz, [jak przygotować adres HTTPS gospodarza](settings/multiplayer.md#prepare-the-hosts-https-address). |
| Zaproszenie nie działa | Sprawdź, czy aplikacja gościa ma dostęp do portu pokoju i ufa certyfikatowi dla dokładnie tej nazwy hosta. W sieci Tailscale połącz obie aplikacje z tą samą siecią i użyj pełnej nazwy `.ts.net`. Pozostaw włączoną weryfikację certyfikatu. Nie udostępniaj zwykłego portu aplikacji Marinara. |
| Certyfikat się zmienił | Poproś o nowy kod. Przed wpisaniem hasła porównaj **Host fingerprint** (odcisk hosta) z wartością podaną przez gospodarza. |
| Oczekiwanie na zatwierdzenie | Poproś gospodarza, żeby otworzył **Players** (gracze) i wybrał **Approve** (zatwierdź). Historię zobaczysz dopiero po zatwierdzeniu. |
| Połączenie przerwane | Nie zamykaj aplikacji Marinara, gdy próbuje się ponownie połączyć. Po restarcie dołącz od nowa. Żeby użyć tej samej nazwy persony, poproś gospodarza o usunięcie starego miejsca. |
| Gra czeka | Sprawdź **Players**. Jeśli ktoś jest offline, gospodarz może wybrać **Record pass** (odnotuj pas), **Remove player** (usuń gracza) lub **Pause session** (wstrzymaj sesję). |
| Mistrz gry nie odpowiada | Sprawdź połączenie gospodarza z AI i limit generowania. Jeśli przygotowanie gry się nie udało, ponownie wybierz **Start game** (rozpocznij grę). Jeśli widzisz **Try the round again** (ponów rundę), użyj tej opcji, żeby zachować akcje wszystkich graczy. |
| Runda przerwana | Sprawdź zapisaną narrację i stan gry. Jeśli mistrz gry odpowiedział, ale nie udało się zapisać zmian postaci, **Try the round again** dokończy zapis. **Resume session** (wznów sesję) zapisze oczekujące zmiany i przejdzie dalej. |
| Niedostępne polecenie lub brak multimediów | Poproś gospodarza o pozwolenie na [udostępnianie sceny](settings/multiplayer.md#share-a-scene). Sprawdź [Co działa we wspólnym pokoju](settings/multiplayer.md#what-works-in-a-shared-room). Nie instaluj plików ani rozszerzeń od innych graczy. |

Jeśli karta zmieniła się podczas edycji, skopiuj zmiany, które chcesz zachować. Wybierz **Discard edits** (odrzuć zmiany), żeby wczytać najnowszą kartę, i ponownie wprowadź zmiany. Jeśli brakuje opcji **Character** (postać), sprawdź, czy obie osoby mają aktualną wersję aplikacji Marinara i czy gospodarz rozpoczął grę.

Zgłaszając błąd połączenia, podaj tryb, platformę, widoczny błąd i informację, czy zatwierdzenie zadziałało. Nie publikuj zaproszeń, haseł pokoju, tokenów sesji, prywatnych historii ani kluczy API.

<a id="get-more-help"></a>

## Uzyskiwanie dalszej pomocy

<a id="report-a-problem-in-the-app"></a>

### Zgłaszanie problemu w aplikacji

Do tego formularza nie potrzebujesz konta w serwisie GitHub ani Discord, ale nikt nie może odpowiedzieć na zgłoszenie.

1. Otwórz **Settings** (Ustawienia) i kliknij **Report a problem** (zgłoszenie problemu) na samym dole. Na ekranie głównym ten formularz jest też w skrótach, obok **FAQ**.
2. Wybierz rodzaj problemu i napisz, co się stało. Nie podawaj haseł, kluczy ani danych osobowych.
3. Kliknij **Check before sending** (sprawdzenie przed wysłaniem). Zobaczysz wszystko, co zawiera zgłoszenie. Żeby coś zmienić, kliknij **Go back** (powrót).
4. Kliknij **Send** (wysłanie).

Jeśli się nie udało, formularz podaje powód i zachowuje wpisany tekst. Kliknij **Try again** (ponowna próba).

Zgłoszenie trafia do zespołu aplikacji Marinara na Discordzie i jest usuwane po 90 dniach. Tak jak przy każdej otwieranej stronie internetowej, żądanie pokazuje też twój adres internetowy i adres, pod którym otwierasz aplikację Marinara.

### Pytania do społeczności

W serwisie GitHub i na Discordzie inni mogą ci odpowiedzieć. Najpierw przygotuj pytanie:

1. Otwórz **Settings → Advanced → Debug & support** (ustawienia, zaawansowane, debugowanie i wsparcie) i włącz **Debug mode**. Zapisuje on prompt i odpowiedź w konsoli serwera.
2. Zanotuj system operacyjny, wersję Node.js i pełną treść błędu z konsoli.
3. Zanim cokolwiek udostępnisz, usuń klucze API, tokeny dostępu, sekrety administratora i prywatną treść czatów.

Potem wybierz, gdzie chcesz zapytać:

- Przejrzyj [otwarte zgłoszenia](https://github.com/Pasta-Devs/Marinara-Engine/issues).
- Dołącz do serwera [Discord](https://discord.com/invite/KdAkTg94ME).
- Zgłoś błąd w tym samym systemie zgłoszeń w serwisie GitHub, dołączając powyższe informacje.

## Powiązane przewodniki

- [Najczęściej zadawane pytania](FAQ.md)
- [Konfiguracja serwera](CONFIGURATION.md)
- [Dostęp zdalny](REMOTE_ACCESS.md)
- [Aktualizacja aplikacji Marinara Engine](UPGRADING.md)
- [Łączenie z dostawcą AI](connections/connecting-to-a-provider.md)
- [Konfiguracja modelu wbudowanego](connections/local-model.md)
- [Game mode: pierwsze kroki](game/getting-started.md)
- [Przegląd ustawień](settings/settings-overview.md)
- [Tryb wieloosobowy](settings/multiplayer.md)

<details>
<summary>Dla opiekunów projektu: aktualizacja przypiętych lokalnych środowisk uruchomieniowych</summary>

Archiwa źródeł generowane przez serwis GitHub nie muszą pozostawać identyczne bajt po bajcie, nawet jeśli zawartość commita się nie zmienia. Nigdy nie "naprawiaj" niezgodności zgłoszonej przez użytkownika, przyjmując bajty z jego komputera ani osłabiając weryfikację. Dane wejściowe środowiska uruchomieniowego przypinaj ponownie wyłącznie w zmianie kodu aplikacji Marinara Engine, która przeszła recenzję:

1. Wybierz niezmienną rewizję lub plik wydania z repozytorium źródłowego i przejrzyj zmiany po stronie źródła.
2. Pobierz artefakt do katalogu tymczasowego, zapisz jego dokładny rozmiar w bajtach i niezależnie oblicz skrót SHA-256.
3. Wpisz rewizję, adres URL, rozmiar i skrót do pliku `runtime-integrity-manifest.ts`. W przypadku MLX wygeneruj ponownie plik `packages/server/src/assets/mlx-runtime-requirements.lock` z pliku `.in`, używając przypiętej wersji uv na Apple Silicon i Python 3.12, przejrzyj każdą zmianę zależności i zaktualizuj `requirementsLockSha256`.
4. Uruchom `pnpm regression:runtime-integrity`, `pnpm check` oraz prawdziwą, czystą instalację środowiska uruchomieniowego na platformie, której dotyczy zmiana.
5. Wydaj sprawdzoną aktualizację aplikacji Marinara Engine, zanim poprosisz użytkowników o ponowną próbę. Nie udostępniaj ręcznego obejścia sumy kontrolnej.

</details>
