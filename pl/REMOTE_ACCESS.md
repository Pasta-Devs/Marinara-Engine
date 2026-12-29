# Dostęp zdalny: logowanie i lista dozwolonych adresów IP

Ten przewodnik wyjaśnia, jak połączyć się z aplikacją Marinara Engine z innego urządzenia, na przykład telefonu lub laptopa, i jak zablokować dostęp obcym. Opisuje główną opcję: logowanie. Obejmuje też listę dozwolonych adresów IP, proxy logowania, HTTPS, Admin Access i komunikat CSRF o zablokowanym zapisie. Większość tych ustawień znajduje się w pliku `.env` serwera. Logowanie można też skonfigurować w aplikacji.

Kilka pojęć, które wracają w całym przewodniku:

- Plik `.env`: zwykły plik tekstowy z ustawieniami odczytywanymi przez serwer. Jego lokalizacja zależy od sposobu instalacji aplikacji Marinara Engine; zobacz [Gdzie znajduje się plik .env](#where-the-env-file-lives).
- Loopback: komputer, na którym rzeczywiście działa serwer. Jego adres to `127.0.0.1` albo `localhost`.
- Dostęp zdalny: otwarcie aplikacji Marinara na dowolnym urządzeniu, które NIE jest komputerem z serwerem.

<a id="access-from-a-phone-or-tablet"></a>

## Dostęp z telefonu lub tabletu

Wykonaj te kroki, żeby otworzyć aplikację Marinara Engine z telefonu, tabletu lub innego komputera w tej samej sieci. Dla urządzenia w innej sieci użyj zamiast tego [Tailscale](#connect-from-anywhere-with-tailscale).

Zanim zaczniesz, umożliw innym urządzeniom dostęp do serwera:

- **Programy uruchamiające** (`start.bat`, `start.sh`, `start-termux.sh`, instalator dla systemu Windows): nie trzeba nic robić. Nasłuchują na każdym interfejsie sieciowym.
- **Aplikacja desktopowa:** wykonaj instrukcje z sekcji [Zezwalanie na połączenia z innych urządzeń](installation/desktop-app.md#let-other-devices-connect).
- **Docker lub Podman:** wykonaj instrukcje z sekcji [Otwieranie aplikacji Marinara Engine z innego urządzenia](installation/containers.md#open-marinara-from-another-device).
- **`pnpm start`:** ustaw `HOST=0.0.0.0` w `.env` i uruchom ponownie.
- **Aplikacja na system Android, aplikacja na iPhone'a i iPada:** Marinara działająca wewnątrz aplikacji odpowiada tylko tej aplikacji, więc inne urządzenia nie mogą jej otworzyć.

1. Skonfiguruj logowanie (zobacz [Opcja 1](#option-1-login-recommended)). Z innego urządzenia możesz to zrobić na stronie blokującej dostęp, używając jednorazowego kodu konfiguracji z logu serwera.
2. Na komputerze, na którym działa Marinara, przejdź do **Settings → Advanced → Access** (ustawienia, zaawansowane, dostęp). Pod **Open on a phone or tablet** (otwarcie na telefonie lub tablecie) zobaczysz adres i jego kod QR, na przykład `http://192.168.1.50:7860`. Jeśli adresów jest kilka, wybierz ten dla sieci, z której korzysta drugie urządzenie.
3. Na drugim urządzeniu zeskanuj kod QR aparatem lub otwórz adres w przeglądarce. W [aplikacji na system Android](installation/android-app.md#connect-to-marinara-on-another-device) lub [aplikacji na iPhone'a i iPada](installation/iphone-app.md#connect-to-marinara-on-another-device) zamiast tego połącz się z nim w aplikacji.
4. Zaloguj się nazwą użytkownika i hasłem. Aby dodać kolejne urządzenia bez wpisywania hasła, użyj **Add a device** (Dodaj urządzenie) w **Settings → Advanced → Access**.

Na drugim urządzeniu nie używaj `127.0.0.1` ani `localhost`. Taki adres oznacza samo to urządzenie. W przeglądarce Safari na iPhonie lub iPadzie możesz potem dodać aplikację Marinara Engine do ekranu początkowego: zobacz [Dodawanie do ekranu początkowego](installation/ios-pwa.md#add-to-home-screen).

<a id="find-the-address-yourself"></a>

### Samodzielne znalezienie adresu

Sekcja **Access** nie pokazuje adresu w kontenerze Docker, bo Marinara nie widzi tam adresu samego komputera. Jeśli wyświetla **Marinara answers only this computer** (Marinara odpowiada tylko temu komputerowi), najpierw ustaw `HOST` zgodnie z opisem powyżej. Aby znaleźć adres:

- Windows (wiersz polecenia): uruchom `ipconfig` i odczytaj **IPv4 Address** (Adres IPv4).
- Linux: uruchom `hostname -I`.
- macOS: uruchom `ipconfig getifaddr en0`.
- Termux: program uruchamiający wypisuje cały adres po `LAN access:`.

Na drugim urządzeniu otwórz `http://<address>:7860`, używając własnej wartości `PORT`, jeśli jest zmieniona. W kontenerze Docker użyj opublikowanego portu.

Jeśli strona w ogóle się nie ładuje, serwer może być nieosiągalny. Sprawdź ustawienie `HOST`, wartość `PORT` i zaporę sieciową. Jeśli zamiast tego pojawia się błąd 403, urządzenie może połączyć się z serwerem, ale nie ma jeszcze pozwolenia na dostęp. Sprawdź ponownie logowanie lub listę dozwolonych adresów. Więcej przyczyn opisuje sekcja [Aplikacja nie ładuje się na telefonie lub innym urządzeniu](TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device).

<a id="connect-from-anywhere-with-tailscale"></a>

## Łączenie z dowolnego miejsca przez sieć Tailscale

[Tailscale](https://tailscale.com) to prywatna sieć dla twoich własnych urządzeń. Użyj jej, żeby otworzyć aplikację Marinara na telefonie albo laptopie, w domu lub poza domem, bez otwierania portów na routerze i bez udostępniania aplikacji Marinara w publicznym internecie. Marinara ufa urządzeniom, które łączą się bezpośrednio przez sieć Tailscale, więc nie musisz ustawiać logowania.

1. Zainstaluj aplikację Tailscale na komputerze, na którym działa aplikacja Marinara, oraz na drugim urządzeniu. Pobierzesz ją ze strony [tailscale.com/download](https://tailscale.com/download).
2. Na obu urządzeniach zaloguj się w usłudze Tailscale tym samym kontem.
3. Uruchom aplikację Marinara za pomocą `start.sh`, `start.bat`, `start-termux.sh` albo instalatora Windows. Te sposoby uruchomienia pozwalają innym urządzeniom się połączyć. Jeśli zamiast tego uruchamiasz `pnpm start`, najpierw dodaj `HOST=0.0.0.0` do pliku `.env` (zobacz [Gdzie znajduje się plik .env](#where-the-env-file-lives)). W przypadku aplikacji desktopowej wykonaj instrukcje z sekcji [Zezwalanie na połączenia z innych urządzeń](installation/desktop-app.md#let-other-devices-connect).
4. Ustal adres Tailscale komputera, na którym działa aplikacja Marinara. Otwórz na nim aplikację Tailscale albo uruchom polecenie `tailscale ip -4`. Adres zaczyna się od `100.`, na przykład `100.101.102.103`.
5. Na drugim urządzeniu włącz Tailscale i otwórz w przeglądarce adres `http://100.101.102.103:7860`. Użyj własnego adresu, a także własnej wartości `PORT`, jeśli ją zmieniono. Marinara otworzy się bez strony logowania.

Jeśli strona się nie wczytuje, sprawdź, czy na obu urządzeniach włączono Tailscale i czy serwer nasłuchuje z ustawieniem `HOST=0.0.0.0`.

> **Uwaga:** To nie działa w instalacjach w kontenerze Docker. Ruch z sieci Tailscale dociera do kontenera przez bramę sieci Docker, więc Marinara nie widzi, że przyszedł z sieci Tailscale. Najpierw ustaw logowanie ([Opcja 1](#option-1-login-recommended)), a potem opublikuj port poza `127.0.0.1`.

Ze zdalnego urządzenia kopie zapasowe, importy, aktualizacje i inne ryzykowne działania nadal wymagają sekretu administratora. Zobacz [Sekcja Admin Access i działania uprzywilejowane](#admin-access-and-privileged-actions).

## Co Marinara blokuje domyślnie

Świeża instalacja aplikacji Marinara odrzuca połączenia z innych urządzeń, dopóki nie skonfigurujesz kontroli dostępu. Chodzi o ochronę danych. Domyślnie zaufane są tylko trzy rodzaje klientów:

1. Loopback (`127.0.0.1` lub `::1`), czyli sam komputer z serwerem. Nie liczą się do niego goście przekazywani przez odwrotne proxy albo tunel na tym samym komputerze; zobacz [Odwrotne proxy i tunele na tym samym komputerze](#reverse-proxies-and-tunnels-on-the-same-computer).
2. Urządzenia w sieci Tailscale. Tailscale to narzędzie do prywatnych sieci, a jego adresy mieszczą się w zakresie `100.64.0.0/10`.
3. Klienci Docker na tym samym hoście. Marinara rozpoznaje własne sieci kontenera i jego dokładną bramę domyślną, co obejmuje też Docker Desktop i niestandardowe pule adresów, ale tylko gdy nie ustawiono logowania, `IP_ALLOWLIST` ani `TRUSTED_AUTH_PROXY`. Przy `BYPASS_AUTH_DOCKER=true` ufa też całemu zakresowi sieci mostkowej `172.16.0.0/12`, nawet po ustawieniu logowania; zobacz [Kontrola dostępu](CONFIGURATION.md#access-control).

Wszystko inne, na przykład telefon w tej samej sieci Wi-Fi albo klient z publicznego internetu, jest zablokowane do czasu ustawienia logowania. Zablokowane urządzenie, które otworzy aplikację Marinara w przeglądarce, widzi stronę konfiguracyjną. Jej tytuł brzmi **This Marinara Engine install needs a login before remote devices can connect.** Strona ma formularz na jednorazowy kod konfiguracji z logu serwera, więc możesz ustawić logowanie z tego urządzenia.

Bez żadnej zmiany i bez ustawienia hasła Marinara nadal wpuszcza tylko te trzy zaufane źródła. To bezpieczne ustawienie domyślne.

<a id="where-the-env-file-lives"></a>

## Gdzie znajduje się plik .env

Lokalizacja `.env` zależy od sposobu instalacji aplikacji Marinara Engine: aplikacja desktopowa przechowuje go w swoim folderze danych, Docker w `/app/data/.env`, a pozostałe instalacje w folderze projektu. Marinara tworzy pusty plik przy pierwszym uruchomieniu. Tabelę i instrukcje dodawania wiersza znajdziesz w sekcji [Edycja pliku .env](CONFIGURATION.md#edit-the-env-file).

Otwórz plik `.env` w dowolnym edytorze tekstu. Większość ustawień dostępu działa w ciągu kilku sekund, bez restartu: dotyczy to Basic Auth, listy dozwolonych adresów IP, sekretu administratora i źródeł CSRF. Kilka ustawień niskiego poziomu nadal wymaga restartu, w tym `PORT`, `HOST` oraz ścieżki do certyfikatu HTTPS.

Czasem inne urządzenia w ogóle nie docierają do serwera i zamiast błędu 403 dostają przekroczony limit czasu. Wtedy serwer prawdopodobnie nasłuchuje tylko na lokalnym komputerze. Ustaw nasłuchiwanie na wszystkich interfejsach sieciowych:

```env
HOST=0.0.0.0
```

Programy uruchamiające (`start.bat`, `start.sh`, `start-termux.sh`) ustawiają `HOST=0.0.0.0` za ciebie. Bezpośrednie uruchomienie `pnpm start` ani aplikacja desktopowa tego nie robią.

Domyślny adres wiązania zależy od sposobu uruchomienia aplikacji Marinara Engine:

| Sposób uruchomienia | Domyślna wartość `HOST` |
| --- | --- |
| `pnpm start`, `start-local.bat` | `127.0.0.1` |
| Aplikacja desktopowa | `127.0.0.1`, chyba że jej plik `.env` ustawia `HOST` |
| `start.sh`, `start.bat`, instalator Windows, `start-termux.sh` | `0.0.0.0` |
| Obraz Docker | `0.0.0.0` wewnątrz kontenera |
| `docker-compose.yml` | Publikuje port tylko na `127.0.0.1` |

## Którą opcję wybrać

Czytaj po kolei i zatrzymaj się przy pierwszym pasującym punkcie.

1. Łączysz się wyłącznie bezpośrednio przez sieć Tailscale albo tylko z kontenerów Docker na tym samym komputerze. Przy `pnpm start` bezpośredni klienci Tailscale pomijają logowanie; ustaw `HOST=0.0.0.0`, żeby mogli dotrzeć do serwera. Domyślny plik Compose publikuje tylko na `127.0.0.1`. Jeśli publikujesz port poza loopback, żeby urządzenie Tailscale mogło do niego dotrzeć, najpierw ustaw logowanie. Docker będzie wtedy pytał o nie każde urządzenie, także urządzenia Tailscale, bo Docker widzi je pod adresem bramy. Zobacz [Pominięcie dla sieci Tailscale i kontenerów Docker](#tailscale-and-docker-bypass).
2. Chcesz otworzyć aplikację Marinara na telefonie, tablecie albo laptopie w domowej sieci Wi-Fi. Ustaw logowanie (opcja 1 poniżej).
3. Udostępniasz aplikację Marinara w publicznym internecie. Ustaw logowanie i użyj HTTPS.
4. Proxy logowania w twojej sieci, na przykład tinyauth, Authelia albo Authentik, już pyta każdego gościa o logowanie. Przeczytaj [Proxy logowania (forward auth)](#login-proxies-forward-auth).

Logowanie to najbardziej elastyczny wybór. Działa z każdego adresu IP, nie wymaga konfiguracji na każdym urządzeniu, a każda przeglądarka pozostaje zalogowana.

<a id="option-1-login-recommended"></a>

## Opcja 1: Logowanie (zalecana)

Logowanie to nazwa użytkownika i hasło, których wymaga każde urządzenie zdalne. Możesz je ustawić na trzy sposoby:

- **W Settings.** W przeglądarce, która jest już zalogowana, albo na komputerze z uruchomioną aplikacją Marinara (otwórz `http://localhost:7860`), przejdź do **Settings → Advanced → Access**. Ustaw nazwę użytkownika i hasło w sekcji **Remote login**. Dopóki logowanie nie istnieje, urządzenie, które Marinara odrzuca, na przykład przeglądarka na hoście Docker, może wpisać kod konfiguracji z logu serwera w tym samym miejscu.
- **Za pomocą kodu konfiguracji, z dowolnego urządzenia.** Dopóki nie ustawiono logowania, a serwer nasłuchuje poza loopbackiem, wypisuje w swoim logu jednorazowy kod konfiguracji. Linia logu zaczyna się od `[login] One-time setup code:`. Znajdziesz ją w terminalu, w którym działa aplikacja Marinara. W kontenerze Docker uruchom `docker logs <container> 2>&1 | grep "setup code"`. Ostrzeżenie o odmowie w logu powtarza kod, dopóki logowanie nie istnieje. Potem otwórz aplikację Marinara na dowolnym urządzeniu. Strona, która blokuje urządzenie, ma formularz na kod konfiguracji, nazwę użytkownika i hasło. Kod wygląda tak: `XXXX-XXXX-XXXX-XXXX`. Wielkość liter, spacje i myślniki nie mają znaczenia. Każdy kod działa raz; restart albo reset wypisuje nowy. W kontenerze Docker strona pokazuje też, jak ustawić logowanie w pliku `.env` w folderze danych (`/app/data/.env`) albo na liście `environment:` w pliku compose (potem uruchom `docker compose up -d`). Użyj tego sposobu dla instalacji Docker i NAS, na których host nie ma przeglądarki. Gdy Marinara odrzuci urządzenie, u góry aplikacji pojawia się baner **A device tried to connect** (urządzenie próbowało się połączyć), na komputerze, na którym działa Marinara, i w zalogowanych przeglądarkach.
- **W `.env`.** Dodaj dwie linie:

```env
BASIC_AUTH_USER=alice
BASIC_AUTH_PASS=correct-horse-battery-staple
```

Logowanie w `.env` ma pierwszeństwo przed logowaniem ustawionym w aplikacji i zmieniasz je tylko w `.env`. Zapisz `.env`; zmiana działa w ciągu kilku sekund, bez restartu.

Wybierz silne i unikalne hasło. Aplikacja wymaga co najmniej 10 znaków. Losowe hasło możesz wygenerować:

```bash
openssl rand -base64 24
```

Potem wykonaj te kroki na zdalnym urządzeniu.

1. Otwórz aplikację Marinara w przeglądarce pod adresem serwera, na przykład `http://192.168.1.50:7860`.
2. Zaloguj się na stronie logowania swoją nazwą użytkownika i hasłem.
3. Aplikacja powinna się załadować. Przeglądarka pozostaje zalogowana do roku, dopóki jej nie wylogujesz. Skrypty i klienci API wysyłają nazwę użytkownika i hasło z każdym żądaniem (Basic Auth).

Aby zalogować inne urządzenie bez wpisywania hasła, użyj kodu parowania. Na zalogowanym urządzeniu otwórz **Settings → Advanced → Access** i wybierz **Add a device**. Potem wpisz kod na stronie logowania nowego urządzenia. Kod działa raz, przez kilka minut. Jeśli kod wygasł, pojawi się informujący o tym komunikat. Utwórz nowy kod. W sekcji **Signed-in devices** widzisz każde urządzenie z jego sposobem logowania i datą pierwszego logowania. Możesz wylogować każde urządzenie, także to, z którego korzystasz. Możesz też zmienić albo usunąć hasło. Do tego Marinara prosi o obecne hasło, chyba że pracujesz na komputerze, na którym działa aplikacja Marinara, albo używasz przeglądarki z zapisanym [dostępem administratora](#admin-access-and-privileged-actions).

Jeśli zapomnisz hasła, uruchom `node scripts/reset-login.mjs` w folderze aplikacji Marinara na komputerze, na którym ona działa. W kontenerze Docker uruchom `docker exec <container> node scripts/reset-login.mjs`. To usuwa logowanie ustawione w aplikacji i wylogowuje każdą przeglądarkę. Jeśli serwer nasłuchuje poza loopbackiem, wypisuje wtedy nowy kod konfiguracji. Tylko jeśli to polecenie nie zadziała, usuń zamiast tego `.remote-login.json` i `.remote-sessions.json` z folderu danych. Przy domyślnym `/app/data` uruchom `docker exec <container> rm -f /app/data/.remote-login.json /app/data/.remote-sessions.json`; jeśli zmieniono `DATA_DIR`, użyj tego folderu. Aby zmienić dane logowania ustawione w `.env`, edytuj `.env`.

**Serwer bez interfejsu i bez przeglądarki?** Po uruchomieniu przez `pnpm start` serwer nasłuchuje tylko na loopbacku i nie wypisuje kodu konfiguracji, chyba że ustawisz `HOST`. Na własnym komputerze uruchom `ssh -L 7860:127.0.0.1:7860 user@server`. Potem otwórz tam `http://localhost:7860` i użyj **Settings**.

Po 10 różnych błędnych hasłach lub kodach w ciągu 15 minut Marinara odrzuca logowania z tego adresu z kodem **429 Too Many Requests**, dopóki te 15 minut nie minie. Poprawne hasło wpisane wcześniej zeruje licznik. Za odwrotnym proxy albo tunelem na komputerze z serwerem każda przeglądarka ma własny licznik, a po 50 błędnych próbach odrzucani są wszyscy goście razem. Zalogowanie się nie zeruje tego wspólnego licznika. Licznik zeruje też restart serwera. Przeglądarka, która wciąż jest zalogowana, działa dalej, więc cudze błędne hasła nie zablokują ci dostępu z urządzenia, z którego już korzystasz. Strona logowania podaje, ile minut trzeba czekać. Jeśli zapomnisz hasła, strona logowania ma podpowiedź **Forgot the password?**.

Przeglądarki logują się na stronie `/login`. Zmienna `BASIC_AUTH_REALM` zmienia realm w zapytaniu Basic Auth dla skryptów i klientów API; nie zmienia strony logowania.

Część klientów pomija hasło nawet przy włączonym Basic Auth:

- Loopback (`127.0.0.1`, `::1`), więc na samym komputerze z serwerem hasło nigdy nie jest potrzebne. Goście przekazywani przez odwrotne proxy albo tunel na tym komputerze nadal go potrzebują.
- Każdy adres z `IP_ALLOWLIST`. Uwaga: ustawienie listy blokuje jednocześnie wszystkie adresy spoza niej (zobacz opcję 2).
- Bezpośredni ruch z sieci Tailscale (`100.64.0.0/10`), o ile pominięcie nie zostanie wyłączone.
- Ruch z mostka lub bramy Docker, tylko dopóki nie ustawiono logowania, listy dozwolonych adresów ani `TRUSTED_AUTH_PROXY` (zobacz [Pominięcie dla sieci Tailscale i kontenerów Docker](#tailscale-and-docker-bypass)).
- Adres `/api/health`, dzięki czemu monitory dostępności dalej działają. Odwiedzający, który nie może otworzyć aplikacji, dostaje tylko `{"status": "ok"}`; informacje o wersji, systemie i modelach zostają na tym komputerze, w zaufanych sieciach i w zalogowanych przeglądarkach.

Ważne: Basic Auth tylko koduje hasło, ale go nie szyfruje. Ktoś, kto podsłuchuje niezaszyfrowane połączenie, odczyta je bez trudu. Przy udostępnianiu aplikacji Marinara w publicznym internecie połącz Basic Auth z HTTPS (zobacz niżej).

<a id="option-2-ip-allowlist"></a>

## Opcja 2: lista dozwolonych adresów IP

Lista dozwolonych adresów IP wpuszcza wskazane adresy bez hasła. Sprawdza się wtedy, gdy urządzenia mają stałe adresy IP. Podaj listę adresów lub zakresów rozdzielonych przecinkami:

```env
IP_ALLOWLIST=192.168.1.0/24,203.0.113.42
```

Zapis `/24` w przykładzie to notacja CIDR. CIDR to skrócony sposób zapisania całego zakresu adresów w jednym wpisie. Na przykład `192.168.1.0/24` obejmuje wszystkie adresy od `192.168.1.0` do `192.168.1.255`. Sam adres bez ukośnika, taki jak `203.0.113.42`, pasuje tylko do tego jednego urządzenia.

Szeroki publiczny zakres, na przykład `0.0.0.0/0`, może wpuścić klientów z internetu bez logowania. Wpisuj tylko adresy, którym ufasz.

Jak działa lista dozwolonych adresów IP:

- Każdy adres spoza listy dostaje odpowiedź **403 Forbidden**. Zaufane urządzenia Tailscale i Docker oraz `TRUSTED_AUTH_PROXY` nadal przechodzą, tak jak loopback.
- Urządzenie z listy pomija hasło tylko wtedy, gdy otwiera aplikację Marinara przez adres IP, `localhost`, własną nazwę tego komputera (na przykład `mypc` albo `mypc.local`) lub nazwę z `TRUSTED_HOSTS`. Na inne nazwy `.local` i `.home.arpa` oraz jednoczłonowe nazwy może odpowiedzieć każde urządzenie w sieci, więc przy takiej nazwie urządzenie musi się zalogować. W kontenerze Docker nazwa kontenera nie jest nazwą twojego komputera, więc dopisz do `TRUSTED_HOSTS` nazwę w sieci LAN, której używasz.
- Loopback jest zawsze dozwolony, więc dostępu lokalnego nie da się sobie zablokować. Goście przekazywani przez odwrotne proxy albo tunel na tym samym komputerze nie są ruchem loopback, więc lista ich blokuje. Za proxy używaj Basic Auth.
- W środowiskach Docker Desktop, OrbStack i rootless Docker każde urządzenie dociera do kontenera z tego samego adresu bramy, więc lista nie potrafi ich odróżnić. Tam używaj Basic Auth.
- Bezpośredni ruch z sieci Tailscale też pomija listę. Ruch z mostka lub bramy Docker pomija ją tylko dopóki nie ustawiono logowania, listy dozwolonych adresów ani ważnego `TRUSTED_AUTH_PROXY` (zobacz [Pominięcie dla sieci Tailscale i kontenerów Docker](#tailscale-and-docker-bypass)).
- Marinara pomija błędne wpisy i zapisuje je w logach. Nie powodują awarii serwera.
- Lista pozostaje rygorystyczna nawet przy włączonym Basic Auth. Adresy z listy nie widzą pytania o hasło. Pozostałe adresy dostają **403 Forbidden** i nigdy nie zobaczą okna logowania.

Lista nie tworzy układu mieszanego, w którym wskazane urządzenia wchodzą bez hasła, a reszta się loguje. Jeśli pozostałe urządzenia mają logować się hasłem, zostaw `IP_ALLOWLIST` bez wartości i użyj samego Basic Auth.

Egzekwowanie listy da się wyłączyć na chwilę, bez kasowania jej zawartości. Przydaje się to przy szukaniu problemów z nowego adresu IP. Ustaw flagę włączenia na false:

```env
IP_ALLOWLIST_ENABLED=false
```

<a id="private-network-bypass-reference"></a>

## Pominięcie ochrony w sieci prywatnej (opis)

Kilka flag znosi te ograniczenia dostępu dla zaufanej sieci prywatnej. Służą do specjalnych konfiguracji. Lepszym wyborem jest logowanie. Podobnie jak lista dozwolonych adresów IP działają tylko wtedy, gdy w pasku adresu jest adres IP, `localhost`, własna nazwa tego komputera albo nazwa z `TRUSTED_HOSTS` (zobacz [Opcja 2](#option-2-ip-allowlist)). Flagi i ich ryzyko opisuje [Kontrola dostępu](CONFIGURATION.md#access-control).

<a id="tailscale-and-docker-bypass"></a>

## Pominięcie dla sieci Tailscale i kontenerów Docker

Domyślnie Marinara ufa urządzeniu, które łączy się bezpośrednio przez twoją sieć Tailscale. Ufa też własnemu hostowi kontenera Docker. Podobnie jak lista dozwolonych adresów IP to zaufanie działa tylko wtedy, gdy w pasku adresu jest adres IP, `localhost`, własna nazwa tego komputera albo nazwa z `TRUSTED_HOSTS` (zobacz [Opcja 2](#option-2-ip-allowlist)). Logowanie, lista dozwolonych adresów IP albo `TRUSTED_AUTH_PROXY` wyłącza automatyczne zaufanie do hosta kontenera Docker, więc każde urządzenie potrzebuje wtedy swojego logowania albo miejsca na liście. Flagi, które to zmieniają, opisuje [Kontrola dostępu](CONFIGURATION.md#access-control).

W środowiskach Docker Desktop, OrbStack i rootless Docker każde urządzenie korzystające z opublikowanego portu widać pod adresem bramy Docker. Jeśli opublikujesz port na wszystkich interfejsach (`-p 7860:7860`) i nie ustawisz logowania, wejdzie każdy w twojej sieci. Zostaw port na `127.0.0.1` albo najpierw ustaw logowanie. Dziennik serwera ostrzega o tym przy starcie.

<a id="reverse-proxies-and-tunnels-on-the-same-computer"></a>

## Odwrotne proxy i tunele na tym samym komputerze

Odwrotne proxy albo tunel na komputerze, na którym działa Marinara, na przykład nginx, Caddy, Traefik, HAProxy, Cloudflare Tunnel, Tailscale Serve lub Funnel albo ngrok, łączy się z aplikacją Marinara Engine przez loopback. Marinara odróżnia gości proxy od ciebie po nagłówku przekazywania, który dodaje proxy. Może to być `Forwarded`, `X-Forwarded-For`, `X-Real-IP`, `X-Forwarded-Host`, `X-Forwarded-Proto`, `CF-Connecting-IP`, `True-Client-IP`, jeden z nagłówków tożsamości Tailscale albo `Via`. Każde takie żądanie traktuje wtedy tak, jak należy, czyli jako żądanie zdalnego gościa:

- Obowiązuje logowanie (zobacz [Opcja 1](#option-1-login-recommended)). Bez niego goście widzą stronę konfiguracyjną. Ustaw logowanie w **Settings** na tym komputerze albo w `.env`.
- `IP_ALLOWLIST` blokuje przekazywanych gości, bo proxy ukrywa ich prawdziwe adresy.
- Działania uprzywilejowane wymagają sekretu administratora, a funkcje dostępne tylko przez loopback pozostają niedostępne.

Twoja własna przeglądarka na tym komputerze, otwarta pod adresem `http://127.0.0.1:7860` albo `http://localhost:7860`, nadal działa bez hasła.

<a id="add-a-forwarding-header"></a>

### Dodawanie nagłówka przekazywania

Proxy musi dodawać nagłówek przekazywania. Caddy, Traefik, Cloudflare Tunnel, Tailscale i ngrok robią to domyślnie. nginx i HAProxy nie.

W nginx dodaj tę linię do bloku `location`:

```nginx
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

W HAProxy dodaj tę linię do sekcji `defaults` albo `backend`:

```text
option forwardfor
```

Bez nagłówka przekazywania Marinara odróżni gościa od ciebie tylko po nagłówku Host, który wskazuje inny komputer (domenę albo adres w sieci LAN), po stronie w przeglądarce otwartej pod innym adresem albo po HTTP/1.0, którego nginx w wersjach starszych niż 1.29.7 używa domyślnie. Wszystko inne liczy się jako ten komputer i pomija logowanie. nginx 1.29.7 i nowsze wersje używają HTTP/1.1 i wysyłają `Host: 127.0.0.1:7860`, więc skrypt, który wywołuje proxy, wygląda jak twoja własna przeglądarka. Proxy, które przekazuje dalej nagłówek Host gościa, pozwala gościowi wysłać `Host: localhost`. Gdy Marinara zauważy gościa przekazanego przez proxy bez nagłówka przekazywania, dziennik serwera ostrzega o tym, a **Settings → Advanced → Access** pokazuje gości proxy pod nagłówkiem **These can open Marinara without a password:** (lista urządzeń wpuszczanych bez hasła).

Narzędzia przekazujące surowe połączenia, takie jak `socat` albo `ssh -R`, nie mogą dodawać nagłówków, więc ich ruch wygląda na lokalny. Nie publikuj nimi aplikacji Marinara Engine.

Gdy do proxy mają dostęp inne osoby, zachowaj też te dwa ustawienia w pliku `.env`:

```env
REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true
MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true
```

`REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true` to wartość domyślna: goście proxy muszą się zalogować. `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` sprawia, że ryzykowne działania wymagają sekretu administratora także na tym komputerze, więc żądanie, które prześlizgnie się bez nagłówka, i tak nie może z nich skorzystać. Najpierw ustaw sekret administratora w pliku `.env` (zobacz [Ustawianie sekretu administratora w pliku .env](#set-the-admin-secret-in-env)).

Jeśli twoje proxy już wymusza logowanie każdego gościa, zanim cokolwiek przekaże, zobacz [Proxy logowania (forward auth)](#login-proxies-forward-auth).

<a id="login-proxies-forward-auth"></a>

## Proxy logowania (forward auth)

Proxy typu forward-auth, na przykład [tinyauth](https://tinyauth.app), [Authelia](https://www.authelia.com), [Authentik](https://goauthentik.io) albo oauth2-proxy, pyta każdego gościa o logowanie, zanim przekaże żądanie. Jeśli takie proxy to jedyna droga do aplikacji Marinara, możesz pominąć drugie logowanie w aplikacji Marinara Engine. Nie ustawiaj tego bez takiego proxy.

Wpisz adres proxy w `.env`:

```env
TRUSTED_AUTH_PROXY=192.168.1.5
```

Marinara wpuszcza wtedy każde żądanie, którego połączenie pochodzi z tego adresu. Nie pyta ich o własne logowanie i nie wypisuje kodu konfiguracji. Marinara sprawdza adres samego połączenia. Do tej decyzji ignoruje nagłówki przekazywania, takie jak `X-Forwarded-For`. Żądania z proxy przechodzą też przez `IP_ALLOWLIST`, bo to proxy decyduje, kto wchodzi. Nie liczą się jako lokalne, więc działania uprzywilejowane nadal wymagają sekretu administratora. **Settings → Advanced → Access** pokazuje **Trusted login proxy: Set**, dopóki to ustawienie jest aktywne.

Zanim to ustawisz:

- **Proxy musi pytać o logowanie na każdej ścieżce.** Dotyczy to `/api/`, połączeń WebSocket i plików statycznych. Ścieżka, którą proxy przepuszcza bez logowania, jest otwarta dla wszystkich.
- **Do aplikacji Marinara nie wolno dojść z pominięciem proxy.** Powiąż aplikację Marinara Engine z adresem, do którego dociera tylko proxy, albo zablokuj jej port zaporą. W kontenerze Docker umieść proxy i aplikację Marinara Engine w tej samej sieci Docker, nadaj proxy stały adres w tej sieci i nie publikuj portu aplikacji Marinara Engine. Jeśli proxy działa na hoście Docker, opublikuj port tylko na loopbacku (`127.0.0.1:7860:7860`): Docker Desktop i OrbStack pokazują każdego klienta LAN opublikowanego portu pod adresem bramy Docker, czyli tym samym adresem co proxy. Jeśli inne urządzenie może połączyć się z aplikacją Marinara Engine bezpośrednio, pomija logowanie proxy.
- **Wpisz tylko własny adres proxy.** Zakres musi mieścić się w prywatnej przestrzeni adresowej; Marinara ignoruje inne zakresy. Zapisuje ostrzeżenie dla każdego zakresu, bo każde urządzenie w zakresie pomija logowanie.
- **Dodaj publiczną nazwę jak dla każdego innego proxy.** Wpisz nazwę hosta w `TRUSTED_HOSTS`, a źródło w `CSRF_TRUSTED_ORIGINS` (zobacz [Dlaczego zapis jest blokowany (CSRF)](#why-is-my-save-blocked-csrf)).

Gdy ustawiono `TRUSTED_AUTH_PROXY`, Marinara wyłącza też automatyczne zaufanie do hosta kontenera Docker. Goście bezpośredni, którzy nie są proxy, potrzebują logowania do aplikacji Marinara Engine albo listy dozwolonych adresów IP.

Jeśli proxy działa na tym samym komputerze co Marinara, użyj `TRUSTED_AUTH_PROXY=127.0.0.1` i skieruj proxy na `127.0.0.1:7860`, nie na `localhost:7860`. Proxy, które łączy się z `localhost`, może połączyć się z `::1`, co nie pasuje do `127.0.0.1`. Wtedy każde inne proxy albo tunel na tym komputerze też jest zaufane, więc używaj tego tylko wtedy, gdy proxy logowania jest jedyne. To nie daje gościom przez proxy dostępu lokalnej maszyny.

Przykład dla Caddy, z aplikacją Marinara Engine pod adresem `192.168.1.20:7860`:

```caddy
marinara.example.com {
  forward_auth tinyauth:3000 {
    uri /api/auth/caddy
  }
  reverse_proxy 192.168.1.20:7860
}
```

Dla Authelii użyj `forward_auth authelia:9091` z `uri /api/authz/forward-auth`. Authentik też obsługuje własne strony logowania przez proxy. Umieść jego linie w bloku `route`, żeby Caddy zachował ich kolejność, a ścieżka outpost nie przechodziła sama przez forward auth:

```caddy
marinara.example.com {
  route {
    reverse_proxy /outpost.goauthentik.io/* authentik-server:9000
    forward_auth authentik-server:9000 {
      uri /outpost.goauthentik.io/auth/caddy
    }
    reverse_proxy 192.168.1.20:7860
  }
}
```

Dla Traefika i nginx postępuj według przewodnika forward-auth swojego proxy. Marinara nie potrzebuje niczego więcej poza adresem proxy.

<a id="serving-over-https"></a>

## Udostępnianie przez HTTPS

HTTPS szyfruje połączenie za pomocą TLS. TLS to szyfrowanie, które zamienia zwykły adres `http` w bezpieczny adres `https`. Zawsze używaj HTTPS przy instalacji dostępnej spoza w pełni zaufanej sieci prywatnej, zwłaszcza razem z Basic Auth.

Są na to dwa sposoby.

1. Wbudowany TLS. Wskaż serwerowi plik certyfikatu i plik klucza prywatnego:

```env
SSL_CERT=/path/to/cert.pem
SSL_KEY=/path/to/key.pem
```

2. Odwrotne proxy. Postaw aplikację Marinara za nginx, Caddy, Traefik albo Cloudflare Tunnel. Proxy obsługuje część HTTPS i przekazuje ruch do aplikacji Marinara zwykłym HTTP na tym samym komputerze. Najpierw przeczytaj sekcję [Odwrotne proxy i tunele na tym samym komputerze](#reverse-proxies-and-tunnels-on-the-same-computer).

Zanim ustawisz `SSL_CERT` i `SSL_KEY`, potrzebujesz certyfikatu i klucza. Do użytku lokalnego wygenerujesz je narzędziem `mkcert`, a dla publicznej domeny narzędziem `certbot`. Jeśli plików brakuje albo nie da się ich odczytać, serwer zatrzymuje się przy starcie i podaje dokładne ścieżki, których szukał.

<a id="admin-access-and-privileged-actions"></a>

## Sekcja Admin Access i działania uprzywilejowane

Niektóre działania są szczególnie wrażliwe: czyszczenie danych, tworzenie lub pobieranie kopii zapasowych, import i eksport profili, instalowanie motywów i agentów oraz instalowanie środowiska uruchomieniowego **Built-in model** (Model wbudowany). Wymagają one osobnego wspólnego sekretu, zwanego sekretem administratora, niezależnie od wybranej wyżej opcji dostępu.

Na komputerze z serwerem te działania zwykle udają się bez sekretu administratora. Ze zdalnego urządzenia sekret trzeba najpierw ustawić. Możesz go utworzyć w aplikacji albo ustawić w pliku `.env`.

Zainstalowani agenci, na przykład ci na ekranie głównym, nie wymagają sekretu administratora. Urządzenie zalogowane danymi logowania może z nich korzystać. Instalowanie, aktualizowanie i usuwanie agenta nadal go wymaga.

### Tworzenie sekretu administratora w aplikacji

1. Na komputerze, na którym działa aplikacja Marinara, otwórz sekcję **Settings** (Ustawienia), potem zakładkę **Advanced**, temat **Server & Updates** (serwer i aktualizacje), a następnie sekcję **Admin Access**.
2. Kliknij **Make admin secret** (utworzenie sekretu administratora). Marinara pokazuje nowy sekret jeden raz i zapamiętuje dostęp administratora w tej przeglądarce.
3. Na każdym zdalnym urządzeniu otwórz **Settings** → **Advanced** → **Server & Updates** → **Admin Access**, wpisz sekret w pole i kliknij **Save** (Zapisz). Wielkość liter, spacje i myślniki nie mają znaczenia.

Sekret może utworzyć także przeglądarka z zapisanym dostępem administratora. Przeglądarka zalogowana tylko danymi logowania nie może tego zrobić. Aby usunąć dostęp administratora w jednej przeglądarce, wyczyść pole sekretu i kliknij **Save**.

Przy instalacji w kontenerze Docker przeglądarka łączy się z aplikacją Marinara przez sieć Docker, więc Marinara nie traktuje jej jako tego samego komputera. Pierwszy sekret ustaw zamiast tego w pliku `.env` (zobacz niżej).

Aby zmienić sekret, kliknij **Replace admin secret** (zastąpienie sekretu administratora). Stary sekret przestaje działać na każdym urządzeniu. Aby go wyłączyć, kliknij **Remove admin secret** (usunięcie sekretu administratora). Marinara przechowuje tylko odcisk sekretu, w pliku `.admin-secret.json` w folderze danych. Usunięcie tego pliku również usuwa sekret.

<a id="set-the-admin-secret-in-env"></a>

### Ustawianie sekretu administratora w pliku .env

1. W pliku `.env` wpisz silną, losową wartość i zapisz plik. Zmiana działa w ciągu kilku sekund, bez restartu.

```env
ADMIN_SECRET=some-long-random-string
```

2. Na zdalnym urządzeniu otwórz **Settings** → **Advanced** → **Server & Updates** → **Admin Access**.
3. Wklej tę samą wartość do pola (jego tekst zastępczy to **ADMIN_SECRET**) i kliknij przycisk **Save**.
4. Powinien pojawić się komunikat **Admin access saved for this browser**.

`ADMIN_SECRET` w pliku `.env` ma pierwszeństwo przed sekretem utworzonym w aplikacji. Dopóki jest ustawiony, sekcja **Admin Access** to pokazuje, a sekret zmieniasz wyłącznie w pliku `.env`.

### Warto wiedzieć

- Każda przeglądarka ma własny dostęp administratora. Nie synchronizuje się on między urządzeniami.
- Kliknięcie przycisku **Save** przy pustym polu kasuje sekret i pokazuje komunikat **Admin access cleared for this browser**.
- Gdy osoba prowadząca serwer ustawi `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true`, sekret jest potrzebny nawet na komputerze z serwerem. Wtedy do utworzenia, zastąpienia lub usunięcia sekretu w aplikacji potrzebujesz aktualnego sekretu, więc pierwszy sekret ustaw w pliku `.env`.
- Po 10 różnych błędnych sekretach administratora w ciągu 15 minut Marinara odmawia dostępu administratora z tego adresu z kodem **429 Too Many Requests**, dopóki te 15 minut nie minie, nawet przy poprawnym sekrecie. Blokadę znosi też restart serwera.
- To mechanizm niezależny od Basic Auth i oba da się stosować naraz. Basic Auth pilnuje wejścia do całej aplikacji, a sekret administratora pilnuje niebezpiecznych działań.

Kiedy działanie uprzywilejowane nie uda się na zdalnym urządzeniu, Marinara pokazuje komunikat o błędzie z dwoma rozwiązaniami. Pierwsze: otworzyć aplikację przez localhost. Drugie: skonfigurować sekret administratora w sposób opisany wyżej.

<a id="why-is-my-save-blocked-csrf"></a>

## Dlaczego zapis jest blokowany (CSRF)

CSRF to skrót od cross-site request forgery, czyli fałszowania żądań między witrynami. To zabezpieczenie nie pozwala innej otwartej stronie po cichu zmieniać czegokolwiek w aplikacji Marinara bez twojej zgody. Działa automatycznie i nie ma ustawienia, które trzeba włączyć.

Czasem CSRF blokuje też twoje własne zapisy. Dzieje się tak zwykle przy wejściu do aplikacji Marinara przez publiczną nazwę domeny albo nietypowy port, którego serwer jeszcze nie zna. Poznasz to po dwóch rzeczach.

- Czerwony pasek na górze aplikacji ostrzega, że **Saves will silently fail**, bo to źródło nie jest zaufane. Pasek pokazuje dokładną linię do dopisania w pliku `.env` i ma przycisk **Copy** (Kopiuj).
- Przy faktycznie odrzuconym zapisie pojawia się małe okienko z komunikatem. Jego tytuł to **Save blocked: missing CSRF header**, **Save blocked: cross-site request rejected** albo **Save blocked: origin not trusted**.

Żeby to naprawić, dopisz swój adres do listy zaufanych w pliku `.env`:

```env
CSRF_TRUSTED_ORIGINS=https://chat.example.com,http://203.0.113.10:7831
```

Przy publicznej domenie albo domenie odwrotnego proxy dopuść też nazwę hosta:

```env
TRUSTED_HOSTS=chat.example.com
```

Bezpośrednie adresy w sieci LAN i Tailscale oraz adresy IPv4 i IPv6 nie wymagają `TRUSTED_HOSTS`. Lokalne nazwy `.local`/`.home.arpa` i jednoczłonowe nazwy komputerów są akceptowane automatycznie. Dokładna nazwa hosta wpisana już w `CSRF_TRUSTED_ORIGINS` również przechodzi. Urządzenie, które pomija hasło dzięki swojemu adresowi albo fladze [pominięcia ochrony w sieci prywatnej](#private-network-bypass-reference), potrzebuje `TRUSTED_HOSTS` dla lokalnej nazwy innej niż własna nazwa tego komputera (zobacz [Opcja 2](#option-2-ip-allowlist)).

Loopback, zwykłe adresy w sieci LAN, Tailscale (`100.64.0.0/10`) i mostek Docker (`172.16.0.0/12`) są zaufane automatycznie. Wypisywać trzeba tylko publiczne adresy IP i nazwy domen. Zmiana działa w ciągu kilku sekund, bez restartu.

## Uwaga o blokowanych lokalnych dostawcach

Załóżmy, że łączysz aplikację Marinara z lokalnym dostawcą AI, na przykład takim, który działa na innym komputerze w twojej sieci. Żądanie może zostać odrzucone z komunikatem o "private, loopback, metadata, or reserved IP range". To inne zabezpieczenie, nazywane ochroną SSRF. SSRF to skrót od server-side request forgery, czyli fałszowania żądań po stronie serwera. Blokuje ono wywołania serwera pod adresy prywatne, dopóki nie zostaną dopuszczone. Komunikat błędu podaje dokładną zmienną z pliku `.env`, na przykład `PROVIDER_LOCAL_URLS_ENABLED`. Pełną listę znajdziesz w dokumencie [Konfiguracja serwera](CONFIGURATION.md).

<a id="locked-out-after-updating"></a>

## Zablokowany dostęp po aktualizacji

Marinara wymaga logowania, gdy połączenie przechodzi przez reverse proxy, tunel, Tailscale Serve lub Tailscale Funnel. Wersje do 2.5.0 wpuszczały takie połączenia bez hasła, więc po aktualizacji może pojawić się strona logowania, strona konfiguracji lub błąd **403**.

Jeśli hasło nigdy nie zostało ustawione, pozostałe urządzenia tracą dostęp. Proxy na tym samym komputerze zwykle łączy się z serwerem nasłuchującym tylko na adresie loopback, więc serwer nie wypisuje kodu konfiguracji. Skonfiguruj logowanie na komputerze, na którym działa Marinara.

Aby wrócić:

1. Otwórz aplikację Marinara na komputerze, na którym działa, pod adresem `http://localhost:7860` (lub własnym `PORT`). Użycie lokalne nie wymaga hasła. Na serwerze bez interfejsu najpierw uruchom na własnym komputerze `ssh -L 7860:127.0.0.1:7860 user@server`, potem otwórz tam `http://localhost:7860`. W kontenerze Docker to działa tylko wtedy, gdy nie ustawiono logowania ani `IP_ALLOWLIST`. W przeciwnym razie wpisz kod konfiguracji z logu serwera (`docker logs <container> 2>&1 | grep "setup code"`) na stronie, która cię blokuje, albo w **Settings → Advanced → Access**, albo użyj przeglądarki, która jest jeszcze zalogowana.
2. Przejdź do **Settings → Advanced → Access** i ustaw nazwę użytkownika oraz hasło w sekcji **Remote login**. Albo otwórz plik `.env` na tym komputerze i ustaw `BASIC_AUTH_USER` oraz `BASIC_AUTH_PASS`. Jeśli ustawiono `IP_ALLOWLIST`, dodaj do niej adres swojego drugiego urządzenia albo usuń to ustawienie, bo urządzenie spoza listy dostaje **403** nawet po zalogowaniu.
3. Zaloguj się z drugiego urządzenia tą nazwą użytkownika i tym hasłem.

## Wyszukiwarki

Marinara prosi wyszukiwarki, aby nie indeksowały jego stron (`X-Robots-Tag: noindex, nofollow`). Nie chroni to twojej instalacji i nie usuwa stron, które są już zindeksowane. Aby zachować prywatność instalacji, użyj opisanych wyżej kontroli dostępu.

## Powiązane przewodniki

- [Konfiguracja serwera](CONFIGURATION.md) – pełna lista ustawień z pliku `.env` i przypadki brzegowe.
- [Rozwiązywanie problemów w aplikacji Marinara Engine](TROUBLESHOOTING.md) – błędy połączeń, dostęp z urządzeń mobilnych i więcej.
- [Najczęściej zadawane pytania](FAQ.md) – krótkie odpowiedzi na częste pytania.
