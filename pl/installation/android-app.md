# Przewodnik instalacji aplikacji na system Android

Aplikacja Marinara Engine na system Android działa na telefonie lub tablecie samodzielnie. Nie potrzebuje komputera ani aplikacji Termux. Potrafi też otworzyć aplikację Marinara, która działa na innym urządzeniu, na przykład na twoim komputerze.

<a id="before-you-start"></a>

## Zanim zaczniesz

- Potrzebny jest system Android 8 lub nowszy.
- Żeby Marinara działała na samym telefonie, potrzebny jest też składnik **Android System WebView** w wersji 124 lub nowszej. To część systemu Android, która pokazuje strony internetowe wewnątrz aplikacji. Aktualizuje ją Google Play. Na niektórych telefonach jej rolę pełni Chrome, a aplikacja podaje, którą z nich trzeba zaktualizować.

Ze starszą wersją aplikacja nadal może otworzyć aplikację Marinara na innym urządzeniu.

<a id="install-the-app"></a>

## Instalacja aplikacji

1. Na telefonie dotknij [Pobierz aplikację na system Android](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). Plik nazywa się `marinara-engine-android-app.apk`. APK to plik instalacyjny aplikacji na system Android.
2. Otwórz pobrany plik i pozwól systemowi Android zainstalować aplikację.
3. Otwórz **Marinara Engine**.
4. Pod pytaniem **Are you 18 or older?** (Czy masz ukończone 18 lat?) dotknij **Yes** (tak). **No** (nie) zamyka aplikację.
5. Przeczytaj najważniejsze punkty warunków użytkowania i dotknij **Accept** (akceptuję).

Aplikacja pyta o wiek raz. Jeśli warunki się później zmienią, może pokazać je jeszcze raz.

> **Uwaga:** `marinara-engine-android.apk`, bez `-app` w nazwie, to plik APK dla środowiska Termux. Jest to wcześniejszy sposób korzystania z aplikacji Marinara w systemie Android i osobna aplikacja. Zobacz [przewodnik dla środowiska Termux](android-termux.md).

## Uruchamianie aplikacji Marinara na telefonie

1. Dotknij **Start Marinara Engine** (uruchomienie aplikacji Marinara Engine).
2. Poczekaj, aż otworzy się ekran główny.
3. Dodaj konto usługi AI. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

Gdy następnym razem otworzysz aplikację, Marinara uruchomi się sama.

Czaty i postacie są zapisywane na telefonie. Marinara na telefonie otwiera się tylko w tej aplikacji. Nie da się jej otworzyć w przeglądarce ani na innym urządzeniu.

Jeśli to nie zadziałało:

- **Nie ma przycisku Start Marinara Engine.** Android System WebView lub Chrome jest w zbyt starej wersji. Zaktualizuj w Google Play aplikację wymienioną na ekranie, a potem otwórz Marinara Engine ponownie.
- **This is taking longer than usual.** (To trwa dłużej niż zwykle.) Poczekaj dalej albo dotknij **Try again** (spróbuj ponownie).

Inne komunikaty opisuje sekcja [Problemy z aplikacją na system Android](../TROUBLESHOOTING.md#android-app-problems).

<a id="connect-to-marinara-on-another-device"></a>

## Łączenie z aplikacją Marinara na innym urządzeniu

Zanim zaczniesz, upewnij się, że drugie urządzenie wpuszcza twój telefon i ma ustawione logowanie. Zobacz [Dostęp zdalny](../REMOTE_ACCESS.md#option-1-login-recommended). Oba urządzenia muszą być w tej samej sieci, chyba że używasz sieci [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. Na ekranie startowym dotknij **Click here to connect to it** (kliknij tutaj, żeby się połączyć). Otworzy się pole **Connect to your Engine** (połączenie z twoją aplikacją Marinara Engine).
2. Wpisz adres drugiego urządzenia, na przykład `192.168.1.50:7860`.
   Możesz też dotknąć **Scan** (skanowanie) i skierować aparat na kod QR w **Settings → Advanced → Access** (ustawienia, zaawansowane, dostęp) na drugim urządzeniu. Aplikacja połączy się wtedy sama.
3. Dotknij **Connect** (połącz).
4. Zaloguj się, gdy Marinara o to poprosi.

[Proxy logowania](../REMOTE_ACCESS.md#login-proxies-forward-auth) przed aplikacją Marinara może pokazać w aplikacji własną stronę logowania, ale strona logowania Google się tam nie otwiera.

Po dotknięciu **Scan** aplikacja prosi o dostęp do aparatu. W systemie Android 17 i nowszych Android za pierwszym razem pyta też o uprawnienie **Nearby devices** (urządzenia w pobliżu). Zezwól na nie, bo bez niego aplikacja nie ma dostępu do twojej sieci.

<a id="switch-between-your-phone-and-another-device"></a>

### Przełączanie między telefonem a innym urządzeniem

Aplikacja otwiera ostatnio używaną aplikację Marinara: tę na telefonie albo tę na innym urządzeniu. Żeby się przełączyć, przejdź do **Settings → Advanced → Engine in this app** (ustawienia, zaawansowane, Marinara Engine w tej aplikacji). Dotknij **Connect to another device** (połączenie z innym urządzeniem), gdy Marinara działa na telefonie, albo **Switch Engine** (zmiana urządzenia), gdy działa na innym urządzeniu. Możesz też przytrzymać ikonę aplikacji i dotknąć **Change server** (zmiana serwera).

## Co działa inaczej na telefonie

Gdy Marinara działa na samym telefonie, niektóre rzeczy są niedostępne.

| Czego nie ma na telefonie | Co możesz zrobić |
| --- | --- |
| Built-in model (model wbudowany), lokalna zamiana mowy na tekst i wbudowane głosy | Użyj konta w usłudze. |
| Subskrypcje Claude, ChatGPT i Grok | Użyj klucza API. Subskrypcje potrzebują programu na komputerze. |
| Agenci bez wersji na telefon, na przykład Calls, Noodle i Slurp | Zajrzyj do sekcji **Agent organizer** (organizowanie agentów). Tacy agenci mają tam oznaczenie **No phone version yet** (jeszcze bez wersji na telefon). |
| Pobieranie kart postaci i lorebooków w aplikacji Marinara | Pobierz plik w swojej przeglądarce, a potem [go zaimportuj](../characters/import-export.md#importing-a-character). |
| Tworzenie sprite'ów, usuwanie tła i edycja obrazów | Zrób to na komputerze. |
| Import całego folderu SillyTavern | Importuj postacie, czaty, presety i lorebooki pojedynczo. |
| Praca asystentki Professor Mari na plikach programu | Nie da się tego obejść. Asystentka nadal tworzy i edytuje postacie, persony, lorebooki i presety. |
| Rozszerzenia od innych osób | Użyj aplikacji Marinara na komputerze. Te, które Professor Mari pisze dla ciebie na telefonie, działają. |
| Gra wieloosobowa, wyszukiwanie GIF-ów, osobne okna i plik `.env` z ustawieniami serwera | Użyj aplikacji Marinara na komputerze. |

Własne narzędzia, które uruchamiają skrypt, działają na telefonie, ale na początku są wyłączone. Włącz **Run custom script tools** (uruchamianie własnych narzędzi skryptowych) w **Settings → Advanced → Custom script tools** (ustawienia, zaawansowane, własne narzędzia skryptowe).

Gdy aplikacja jest połączona z innym urządzeniem, pracę wykonuje tamto urządzenie. Brakuje wtedy tylko osobnych okien.

Gdy Marinara działa na samym telefonie, w **Settings → Advanced → Background requests** (ustawienia, zaawansowane, żądania w tle) możesz wyłączyć dwa rodzaje pobierania w tle. **Marinara notices** (powiadomienia Marinara) to pobieranie co godzinę [ostrzeżeń od opiekunów projektu](../CONFIGURATION.md#marinara-notices), na przykład o problemie z bezpieczeństwem. **Background model list refresh** (odświeżanie list modeli w tle) to pobieranie raz dziennie [list modeli z twoich usług online](../CONFIGURATION.md#background-model-list-refresh). Po włączeniu lub wyłączeniu tego drugiego zamknij aplikację i otwórz ją ponownie.

Gdy Marinara działa na samym telefonie, pyta raz o każdą usługę AI, zanim twoje czaty tam trafią. Pytanie brzmi na przykład **Send your chats to …?** (wysłać twoje czaty do …?) z nazwą usługi. Dotknij **Allow** (zezwól), jeśli się zgadzasz. Jeśli dotkniesz **Not now** (nie teraz), nic nie zostanie tam wysłane. Aby zmienić odpowiedź, otwórz **Connections** (Połączenia), dotknij **⋯** przy koncie, wybierz **Edit account** (edycja konta) i zajrzyj do sekcji **What this phone sends** (co wysyła ten telefon). Pytanie nie pojawia się przy modelu na twoim telefonie ani w sieci domowej. To samo pytanie pojawia się, gdy pierwszy raz tłumaczysz wiadomość przez Google Translate lub DeepL. Tę odpowiedź zmienisz w **Chat settings** (ustawienia czatu), w sekcji **Translation** (tłumaczenie). Inne usługi, które konfigurujesz samodzielnie, takie jak [kopiowanie wiadomości na Discord](../integrations/discord-mirror.md) albo webhook własnego narzędzia, nie wywołują pytania.

### Zmiana ikony aplikacji

Otwórz **Settings → Appearance → App style** i wybierz ikonę w części **App icon** (ikona aplikacji). Ekran główny pokaże ją kilka sekund po wyjściu z aplikacji. Zmiana zamyka aplikację, więc przy następnym otwarciu uruchomi się ona od nowa. Zobacz [App icon](../appearance/appearance-settings.md#app-icon).

<a id="leave-the-app-during-a-reply"></a>

### Wychodzenie z aplikacji w trakcie odpowiedzi

Gdy Marinara pisze odpowiedź, możesz przejść do innej aplikacji albo zablokować telefon. Odpowiedź dokończy się w tle. Android może w tym czasie pokazywać powiadomienie **Finishing your reply** (kończenie odpowiedzi).

Aby dostać powiadomienie, gdy odpowiedź jest gotowa:

1. Otwórz **Settings → General → Notifications**.
2. W sekcji **System notifications** (powiadomienia systemowe) włącz **Generation completions** (zakończenie generowania). Android zapyta, czy aplikacja może wysyłać ci powiadomienia.
3. Dotknij **Allow** (zezwól).

Powiadomienie podaje, kto napisał wiadomość, i zawiera tekst "Open Marinara to read it." Dotknij go, aby otworzyć aplikację. Jeśli powiadomienia nie są dozwolone, możesz nadal zezwolić na nie dla aplikacji Marinara Engine w ustawieniach systemu Android.

Gdy aplikacja jest połączona z innym urządzeniem, dostajesz to powiadomienie tylko wtedy, gdy odpowiedź jest gotowa w ciągu kilku sekund po wyjściu z aplikacji. Do dłuższych odpowiedzi użyj [powiadomień push](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

Nie zamykaj aplikacji przesunięciem na liście ostatnich aplikacji i nie dotykaj **Stop** (zatrzymaj) na liście aktywnych aplikacji systemu Android. Niedokończona odpowiedź by przepadła. Odpowiedź może się też urwać, gdy w ustawieniach systemu Android zużycie baterii przez aplikację jest ustawione na **Restricted** (z ograniczeniami).

<a id="update-the-app"></a>

## Aktualizacja aplikacji

Aplikacja nie szuka nowych wersji sama. Swoją wersję sprawdzisz w **Settings → Advanced → App version** (ustawienia, zaawansowane, wersja aplikacji).

Jeśli aplikacja została zainstalowana z Google Play, aktualizuje ją Google Play. Jeśli została zainstalowana z pliku z serwisu GitHub:

1. Jeszcze raz dotknij [Pobierz aplikację na system Android](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). Ten link zawsze prowadzi do najnowszego wydania.
2. Otwórz pobrany plik i pozwól systemowi Android zainstalować go na obecnej aplikacji.

Czaty i ustawienia zostają.

> **Ostrzeżenie:** Nie usuwaj aplikacji, żeby ją zaktualizować. Razem z nią Android usuwa twoje czaty i postacie.

Jeśli aplikacja jest połączona z innym urządzeniem, zaktualizuj aplikację Marinara także na nim. Zobacz [Aktualizacja aplikacji Marinara Engine](../UPGRADING.md).

<a id="switch-to-a-pre-release-channel"></a>

## Przełączanie na kanał przedpremierowy

Kanał wydań to wersja Marinara, którą uruchamia aplikacja. **Latest Stable** jest dołączona do aplikacji. Pozostałe kanały, na przykład **Staging/UAT**, to wersje, które są jeszcze testowane: dostają nowe funkcje jako pierwsze i mogą mieć błędy.

Kanały wydań są tylko w aplikacji z GitHuba. Kopia z Google Play dostaje wersje z Google Play i nie ma **Release Channel**.

1. Otwórz **Settings → Advanced → App Version** (Ustawienia → Zaawansowane → Serwer i aktualizacje) i znajdź **Release Channel** (kanał wydań).
2. Wybierz kanał. Wiersz pod nim mówi, czym jest ten kanał.
3. Stuknij **Switch channel** (Zmień kanał). Aplikacja pobiera kanał i pokazuje postęp.
4. Stuknij **Restart now** (Uruchom ponownie teraz). Marinara uruchamia się ponownie na nowym kanale.

Pobieranie wymaga połączenia z internetem i trochę wolnego miejsca. Aplikacja sprawdza każde pobranie, zanim go użyje. Jeśli kanał dwa razy zatrzyma się podczas uruchamiania, aplikacja wraca do **Latest Stable** i pod **Release Channel** podaje powód. Jeśli twoje dane są już w formacie, którego **Latest Stable** nie potrafi otworzyć, aplikacja zostaje na kanale.

Gdy kanał zapisuje twoje dane w nowszym formacie przechowywania niż obecny, aplikacja najpierw kopiuje dane do kopii zapasowej w swojej prywatnej pamięci. **Latest Stable** w twojej aplikacji może nie otworzyć danych w nowszym formacie. Aby mieć kopię, którą przywrócisz w dowolnym miejscu, [pobierz kopię zapasową](#keep-a-copy-of-your-data) przed zmianą.

<a id="update-a-pre-release-channel"></a>

### Aktualizowanie kanału przedpremierowego

Gdy kanał ma nowszą wersję, Marinara pyta o to przy uruchomieniu. Stuknij **Download update** (Pobierz aktualizację), a gdy będzie gotowa, **Restart now**. Po wybraniu **Later** (Później) Marinara zapyta ponownie następnym razem.

Niektóre wersje kanału wymagają nowszej wersji samej aplikacji. **Release Channel** mówi wtedy, żeby najpierw zaktualizować aplikację: zobacz [Aktualizacja aplikacji](#update-the-app).

<a id="go-back-to-latest-stable"></a>

### Powrót do Latest Stable

Wybierz **Latest Stable** pod **Release Channel**, stuknij **Switch channel**, a potem **Restart now**. Jeśli twoje dane są w formacie przechowywania nowszym, niż potrafi otworzyć **Latest Stable** aplikacji, aplikacja nie pozwoli wrócić. Zostań na kanale, aż aktualizacja aplikacji przyniesie **Latest Stable**, które go otworzy, albo przywróć kopię zapasową sprzed zmiany.

<a id="keep-a-copy-of-your-data"></a>

## Kopia twoich danych

Dane są w prywatnej pamięci aplikacji, której nie może odczytać żadna inna aplikacja. Android usuwa je, gdy usuniesz aplikację albo użyjesz opcji **Clear storage** (wyczyść pamięć). Automatyczne kopie zapasowe są w tej samej pamięci, więc znikają razem z nią.

1. Otwórz **Settings → Data → Backup & restore** (ustawienia, dane, kopia zapasowa i przywracanie).
2. Dotknij **Download backup** (pobranie kopii zapasowej). Aplikacja zapisze plik ZIP w folderze pobranych plików.
3. Skopiuj plik na inne urządzenie.

> **Ostrzeżenie:** Kopia zapasowa zawiera zapisane klucze API oraz plik, który je odblokowuje. Nigdy jej nie udostępniaj.

### Przejście na nowy telefon

Od wersji 12 systemu Android jego własne przenoszenie danych z telefonu na telefon obejmuje też twoje dane, do 2 GB. Powyżej tego rozmiaru nie przenosi niczego i o tym nie informuje. Kopia zapasowa Google w chmurze nigdy nie zawiera twoich danych. Najpierw zrób kopię zapasową, a stary telefon zachowaj, dopóki nie zobaczysz swoich czatów na nowym.

Adres aplikacji Marinara na innym urządzeniu i logowanie do niej się nie przenoszą. Połącz się ponownie na nowym telefonie.

<a id="move-your-data-over-from-termux"></a>

## Przenoszenie danych ze środowiska Termux

Dane ze środowiska Termux przenosisz do aplikacji za pomocą pliku kopii zapasowej. Obie aplikacje mogą być na telefonie jednocześnie, więc nic nie przepadnie, jeśli trzeba będzie zacząć od nowa.

Zanim zaczniesz, [zainstaluj aplikację](#install-the-app). Zwolnij trochę miejsca: oprócz samego pliku kopii zapasowej import potrzebuje jeszcze około dwukrotności jego rozmiaru.

1. Uruchom aplikację Marinara w środowisku Termux i otwórz `http://127.0.0.1:7860` w przeglądarce Chrome na tym samym telefonie. Jeśli masz zmienione `PORT` lub `HOST` albo ustawiony certyfikat (`SSL_CERT`), otwórz zamiast tego adres, który Termux wypisuje po `Local browser URL`. Jeśli nie ma takiej linii, otwórz adres po `Starting Marinara Engine on`.
   Jeśli korzystasz z pliku APK dla środowiska Termux, dotknij **Open in browser** (otwórz w przeglądarce) na jego ekranie uruchamiania, a potem **Retry connection** (ponów połączenie). Nie używaj własnego okna tej aplikacji, bo nie potrafi ono zapisać kopii zapasowej.
2. Poczekaj, aż Marinara skończy odpowiedzi i obrazy. Potem otwórz **Settings → Data → Backup & restore** i dotknij **Download backup**. Chrome zapisze w folderze pobranych plików plik o nazwie `marinara-backup-` z datą.
3. Otwórz aplikację na system Android i dotknij **Start Marinara Engine**. Przejdź do **Settings → Data → Backup & restore**, dotknij **Import profile (JSON/ZIP)** (import profilu JSON/ZIP) i wybierz plik. Aplikacja pokaże listę tego, co znalazła. Dotknij **Dane** (import) i poczekaj na komunikat **Profile import complete with warnings** (Import profilu zakończony z ostrzeżeniami). Ostrzeżenia wymieniają to, co zostało zaimportowane, ale jest wyłączone.
4. Wpisz ponownie klucze API, włącz to, czego chcesz używać, i zainstaluj ponownie swoich agentów.
5. Zanim usuniesz aplikację Termux, sprawdź, czy wszystko zostało zaimportowane, bo usunięcie aplikacji Termux usuwa jej dane. Przejrzyj czaty i obrazy. Potem otwórz plik kopii zapasowej w aplikacji do plików i przeczytaj w nim `RESTORE.txt`. Jeśli Marinara nie mogła odczytać jakiegoś pliku lub folderu, notatka kończy się ostrzeżeniem z jego nazwą, a ta część nie została zaimportowana. Gdy niczego nie brakuje, usuń plik kopii zapasowej z folderu pobranych plików albo przenieś go w bezpieczne miejsce. Zawiera wszystkie czaty i zapisane klucze API.

Jeśli to nie zadziałało:

- **Aplikacja informuje, że w pliku ZIP brakuje pliku zasobu.** Dotknij **Cancel** (anulowanie) i utwórz nową kopię zapasową. Jeśli aplikacja znowu wymienia ten sam plik, Marinara w środowisku Termux nie potrafi go odczytać. Zaimportuj mimo to. Cała reszta zostanie zaimportowana.
- **`Import failed: ENOSPC: no space left on device`.** Telefon jest pełny. Dane w aplikacji są takie jak przedtem. Zwolnij trochę miejsca, a potem zaimportuj ponownie.
- **Plik JSON jest za duży.** To plik z funkcji **Export profile** (eksport profilu). Użyj zamiast niej **Download backup**.

### Co jest importowane

- Postacie, persony i grupy.
- Każdy czat z wiadomościami, swipe'ami i gałęziami oraz z podsumowaniami i wspomnieniami.
- Lorebooki, presety, profile ustawień, skrypty regex, agenci i gry.
- Galerie, tła, sprite'y, awatary, czcionki, emoji, naklejki, dźwięki i źródła wiedzy.
- Ustawienia, poza kilkoma, które należą do jednej instalacji, takimi jak powiadomienia push i adres serwera mowy. Zobacz [ich listę](../data/backup-and-restore.md#enter-your-keys-again).

### Co jest importowane jako wyłączone

Plik może pochodzić od kogoś innego, więc każdy import wyłącza poniższe rzeczy. Sprawdź je, a potem włącz te, których chcesz używać.

- Konta w panelu **Connections** (Połączenia). Każde konto pozostaje wyłączone, dopóki go nie otworzysz, nie sprawdzisz i nie zapiszesz, a żadne nie jest domyślne.
- Własne narzędzia, które uruchamiają skrypt lub wywołują webhook. Narzędzie, które uruchamia skrypt, wymaga też włączenia **Run custom script tools** w **Settings → Advanced → Custom script tools**. Zobacz [Script](../extending/custom-tools.md#script).
- Instrukcje asystentki Professor Mari.
- Rozszerzenia. Nie można ich włączyć, gdy Marinara działa na telefonie, nawet jeśli napisała je dla ciebie Professor Mari. Marinara traktuje każde zaimportowane rozszerzenie jak rozszerzenie od kogoś innego.
- Używany motyw.

### Co nie jest importowane

- Klucze API, wartości własnych nagłówków konta, adresy webhooków i klucze agentów.
- Powiązanie gałęzi z czatem, z którego powstała. Same gałęzie są na miejscu, ze swoimi nazwami.
- Zainstalowani agenci. Większość ich danych jest importowana i znów je zobaczysz, gdy zainstalujesz agenta. Dane agenta Slurp nie są importowane.
- Pobrane modele, starsze kopie zapasowe i logi.

<a id="report-a-problem"></a>

## Zgłaszanie problemu

Aplikacja ma formularz do zgłaszania błędów. Nie potrzebujesz do niego konta w serwisie GitHub ani Discord.

1. Otwórz **Settings** (Ustawienia) i dotknij **Report a problem** (zgłoszenie problemu) na samym dole. Na ekranie głównym ten formularz jest też w skrótach, obok **FAQ**.
2. Wybierz rodzaj problemu i napisz, co się stało. Nie podawaj haseł, kluczy ani danych osobowych. Obrazów nie można wysłać, więc opisz, co na nich widać.
3. Po wybraniu **Offensive AI reply** (obraźliwa odpowiedź AI) możesz też wkleić tę odpowiedź. Aplikacja wpisuje usługę AI i model otwartego czatu.
4. Dotknij **Check before sending** (sprawdzenie przed wysłaniem). Aplikacja pokazuje wszystko, co zawiera zgłoszenie. Żeby coś zmienić lub usunąć, dotknij **Go back** (powrót).
5. Dotknij **Send** (wysłanie).

Jeśli się nie udało, aplikacja podaje powód i zachowuje wpisany tekst. Dotknij **Try again** (ponowna próba).

Zgłoszenie trafia do zespołu aplikacji Marinara na Discordzie i jest usuwane po 90 dniach. Nikt nie może na nie odpowiedzieć, bo nie zawiera danych kontaktowych. Jeśli chcesz dostać odpowiedź, napisz na adres marinara_spaghetti@proton.me.

Tak jak przy każdej otwieranej stronie internetowej, żądanie pokazuje też twój adres internetowy. Gdy aplikacja jest połączona z innym urządzeniem, widać też adres aplikacji Marinara na tym urządzeniu.

## Powiązane przewodniki

- [Instalacja aplikacji Marinara Engine](../INSTALLATION.md)
- [Aktualizacja aplikacji Marinara Engine](../UPGRADING.md)
- [Kopia zapasowa i przywracanie danych aplikacji Marinara](../data/backup-and-restore.md)
- [Dostęp zdalny: logowanie i lista dozwolonych adresów IP](../REMOTE_ACCESS.md)
