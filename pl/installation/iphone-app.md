# Przewodnik instalacji aplikacji na iPhone'a i iPada

Aplikacja Marinara Engine na iPhone'a i iPada działa na urządzeniu samodzielnie. Nie potrzebuje komputera. Potrafi też otworzyć aplikację Marinara, która działa na innym urządzeniu, na przykład na twoim komputerze.

Aplikacja jest w fazie testów i trafi do App Store, gdy Apple ją zatwierdzi. Jak do tego czasu korzystać z aplikacji Marinara, opisuje [Instalacja Marinara Engine](../INSTALLATION.md).

Gdy ten przewodnik mówi o iPhonie, chodzi też o iPada. Sama aplikacja na obu urządzeniach pisze "phone" (telefon).

## Zanim zaczniesz

- Do zainstalowania aplikacji potrzebujesz systemu iOS 16 lub iPadOS 16 albo nowszego.
- Żeby Marinara działała na samym iPhonie, potrzebujesz systemu iOS 17.4 lub iPadOS 17.4 albo nowszego.

Ze starszą wersją aplikacja nadal może otworzyć aplikację Marinara na innym urządzeniu.

## Pierwsze otwarcie aplikacji

1. Otwórz **Marinara Engine**.
2. Pod pytaniem **Are you 18 or older?** (Czy masz ukończone 18 lat?) dotknij **Yes** (tak). Jeśli dotkniesz **No** (nie), aplikacja nie przejdzie dalej. Zapyta ponownie, gdy następnym razem ją otworzysz.
3. Przeczytaj najważniejsze punkty warunków użytkowania i dotknij **Accept** (akceptuję).

Aplikacja pyta o wiek raz. Jeśli warunki się później zmienią, może pokazać je jeszcze raz.

W niektórych miejscach iOS prosi zamiast tego o udostępnienie aplikacji twojego przedziału wieku. Aplikacja zapamiętuje tylko to, że jesteś osobą dorosłą, a nie sam przedział. Jeśli go nie udostępnisz, aplikacja zada własne pytanie.

## Uruchamianie aplikacji Marinara na iPhonie

1. Dotknij **Start Marinara Engine** (uruchomienie aplikacji Marinara Engine).
2. Poczekaj, aż otworzy się ekran główny.
3. Dodaj konto usługi AI. Zobacz [Łączenie z dostawcą AI](../connections/connecting-to-a-provider.md).

Gdy następnym razem otworzysz aplikację, Marinara uruchomi się sama.

Czaty i postacie są zapisywane na iPhonie. Tę aplikację Marinara otworzysz tylko w tej aplikacji. Nie otworzy jej Safari, inna aplikacja ani inne urządzenie.

Jeśli to nie zadziałało:

- **Nie ma przycisku Start Marinara Engine.** Masz zbyt starą wersję systemu iOS. Zaktualizuj ją w ustawieniach iPhone'a w **General → Software Update** (Ogólne → Uaktualnienia), a potem otwórz Marinara Engine ponownie.
- **This is taking longer than usual.** (To trwa dłużej niż zwykle.) Poczekaj dalej albo dotknij **Try again** (spróbuj ponownie).

Inne komunikaty opisuje sekcja [Problemy z aplikacją na iPhone'a i iPada](../TROUBLESHOOTING.md#iphone-and-ipad-app-problems).

<a id="connect-to-marinara-on-another-device"></a>

## Łączenie z aplikacją Marinara na innym urządzeniu

Zanim zaczniesz, upewnij się, że drugie urządzenie wpuszcza twojego iPhone'a i ma ustawione logowanie. Zobacz [Dostęp zdalny](../REMOTE_ACCESS.md#option-1-login-recommended). Oba urządzenia muszą być w tej samej sieci, chyba że używasz sieci [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. Na ekranie startowym dotknij **Click here to connect to it** (kliknij tutaj, żeby się połączyć). Otworzy się pole **Connect to your Engine** (połączenie z twoją aplikacją Marinara Engine).
2. Wpisz adres drugiego urządzenia, na przykład `192.168.1.50:7860`.
   Możesz też dotknąć **Scan** (skanowanie) i skierować iPhone'a na kod QR w **Settings → Advanced → Access** (ustawienia, zaawansowane, dostęp) na drugim urządzeniu. Aplikacja połączy się wtedy sama.
3. Dotknij **Connect** (połącz).
4. Za pierwszym razem iOS pyta, czy aplikacja może łączyć się z urządzeniami w twojej sieci lokalnej. Zezwól na to.
5. Zaloguj się, gdy aplikacja o to poprosi.

Adres z `http://` musi być adresem IP, nazwą bez kropek albo nazwą z końcówką `.local`. Każdy inny adres wymaga `https://`.

[Proxy logowania](../REMOTE_ACCESS.md#login-proxies-forward-auth) przed aplikacją Marinara może pokazać w aplikacji własną stronę logowania, ale strona logowania Google się tam nie otwiera.

Jeśli to nie zadziałało:

- **This phone does not let the app reach your network.** Ten komunikat oznacza, że iPhone nie wpuszcza aplikacji do twojej sieci. W ustawieniach iPhone'a otwórz **Privacy & Security → Local Network** (Prywatność i ochrona → Sieć lokalna) i włącz Marinara Engine. Potem dotknij w aplikacji **Try again** (spróbuj ponownie). Marinara działająca na samym iPhonie potrzebuje tego samego uprawnienia, żeby korzystać z modelu w sieci domowej.
- **This phone keeps the app off the camera.** Ten komunikat oznacza, że aplikacja nie ma dostępu do aparatu. Dotknij **Open the app's settings** (otwórz ustawienia aplikacji) i włącz aparat albo wpisz adres. Aplikacja prosi o dostęp do aparatu tylko wtedy, gdy dotkniesz **Scan**.

<a id="switch-between-your-iphone-and-another-device"></a>

### Przełączanie między iPhone'em a innym urządzeniem

Aplikacja otwiera ostatnio używaną aplikację Marinara: tę na iPhonie albo tę na innym urządzeniu. Żeby się przełączyć, przejdź do **Settings → Advanced → Engine in this app** (ustawienia, zaawansowane, Marinara Engine w tej aplikacji). Dotknij **Connect to another device** (połączenie z innym urządzeniem), gdy Marinara działa na iPhonie, albo **Switch Engine** (zmiana urządzenia), gdy działa na innym urządzeniu. Możesz też przytrzymać ikonę aplikacji i dotknąć **Change server** (zmiana serwera).

Czaty z iPhone'a zostają na nim, gdy korzystasz z innego urządzenia. Te dwa miejsca nie mają wspólnych czatów.

## Co działa inaczej na iPhonie

Gdy Marinara działa na samym iPhonie, niektóre rzeczy są niedostępne.

| Czego nie ma na iPhonie | Co możesz zrobić |
| --- | --- |
| Built-in model (model wbudowany), lokalna zamiana mowy na tekst i wbudowane głosy | Użyj konta w usłudze. |
| Subskrypcje Claude, ChatGPT i Grok | Użyj klucza API. Subskrypcje potrzebują programu na komputerze. |
| Agenci bez wersji na telefon, na przykład Calls, Noodle i Slurp | Zajrzyj do sekcji **Agent organizer** (organizowanie agentów). Tacy agenci mają tam oznaczenie **No phone version yet** (jeszcze bez wersji na telefon). |
| Pobieranie kart postaci i lorebooków w aplikacji Marinara | Pobierz plik w przeglądarce Safari, a potem [go zaimportuj](../characters/import-export.md#importing-a-character). |
| Tworzenie sprite'ów, usuwanie tła i edycja obrazów | Zrób to na komputerze. |
| Import całego folderu SillyTavern | Importuj postacie, czaty, presety i lorebooki pojedynczo. |
| Praca asystentki Professor Mari na plikach programu | Nie da się tego obejść. Asystentka nadal tworzy i edytuje postacie, persony, lorebooki i presety. |
| Rozszerzenia od innych osób | Użyj aplikacji Marinara na komputerze. Te, które Professor Mari pisze dla ciebie na iPhonie, działają. |
| Gra wieloosobowa, wyszukiwanie GIF-ów, osobne okna i plik `.env` z ustawieniami serwera | Użyj aplikacji Marinara na komputerze. |

Własne narzędzia, które uruchamiają skrypt, działają na iPhonie, ale na początku są wyłączone. Włącz **Run custom script tools** (uruchamianie własnych narzędzi skryptowych) w **Settings → Advanced → Custom script tools** (ustawienia, zaawansowane, własne narzędzia skryptowe).

Gdy aplikacja jest połączona z innym urządzeniem, pracę wykonuje tamto urządzenie. Brakuje wtedy tylko osobnych okien.

Gdy Marinara działa na samym iPhonie, w **Settings → Advanced → Background requests** (ustawienia, zaawansowane, żądania w tle) możesz wyłączyć dwa rodzaje pobierania w tle. **Marinara notices** (powiadomienia Marinara) to pobieranie co godzinę [ostrzeżeń od opiekunów projektu](../CONFIGURATION.md#marinara-notices), na przykład o problemie z bezpieczeństwem. **Background model list refresh** (odświeżanie list modeli w tle) to pobieranie raz dziennie [list modeli z twoich usług online](../CONFIGURATION.md#background-model-list-refresh). Po włączeniu lub wyłączeniu tego drugiego zamknij aplikację i otwórz ją ponownie.

Gdy Marinara działa na samym iPhonie, pyta raz o każdą usługę AI, zanim twoje czaty tam trafią. Pytanie brzmi na przykład **Send your chats to …?** (wysłać twoje czaty do …?) z nazwą usługi. Dotknij **Allow** (zezwól), jeśli się zgadzasz. Jeśli dotkniesz **Not now** (nie teraz), nic nie zostanie tam wysłane. Aby zmienić odpowiedź, otwórz **Connections** (Połączenia), dotknij **⋯** przy koncie, wybierz **Edit account** (edycja konta) i zajrzyj do sekcji **What this phone sends** (co wysyła ten telefon). Pytanie nie pojawia się przy modelu w sieci domowej. To samo pytanie pojawia się, gdy pierwszy raz tłumaczysz wiadomość przez Google Translate lub DeepL. Tę odpowiedź zmienisz w **Chat settings** (ustawienia czatu), w sekcji **Translation** (tłumaczenie). Inne usługi, które konfigurujesz samodzielnie, takie jak [kopiowanie wiadomości na Discord](../integrations/discord-mirror.md) albo webhook własnego narzędzia, nie wywołują pytania.

### Odtwarzanie muzyki z YouTube

Gdy Marinara działa na samym iPhonie, YouTube gra tylko wtedy, gdy widzisz jego odtwarzacz. Odtwarzacz otwiera się pod górnym paskiem razem z pierwszym utworem. Wstrzymuje się, gdy coś go zasłoni, gdy opuścisz aplikację albo gdy dotkniesz **Pause and hide video** (wstrzymanie i ukrycie wideo), i gra dalej, gdy znowu go widzisz. Użyj przycisków głośności iPhone'a, bo odtwarzacz nie ma regulacji głośności.

Pliki cookie YouTube nie są zapisywane na iPhonie. Znikają, gdy zatrzymasz muzykę, wybierzesz inne źródło muzyki albo zamkniesz aplikację. YouTube wymaga bezpłatnego klucza API. Zobacz [Konfiguracja YouTube](../media/music.md#set-up-youtube).

### Zmiana ikony aplikacji

To ustawienie wymaga systemu iOS 16.4 lub iPadOS 16.4 albo nowszego. Otwórz **Settings → Appearance → App style** i wybierz ikonę w części **App icon** (ikona aplikacji). Ekran początkowy pokaże ją od razu, a iOS poinformuje o zmianie w komunikacie. Zobacz [App icon](../appearance/appearance-settings.md#app-icon).

<a id="leave-the-app-during-a-reply"></a>

### Wychodzenie z aplikacji w trakcie odpowiedzi

Gdy Marinara pisze odpowiedź, możesz przejść do innej aplikacji albo zablokować iPhone'a. Jak długo może pisać dalej, zależy od systemu iOS:

- **iOS 26 i nowsze:** Marinara pisze dalej tak długo, jak pozwala na to iOS. W tym czasie iOS pokazuje aktywność na żywo z tytułem "Finishing what you started" (kończenie tego, co zaczęto) i możesz ją tam zatrzymać. Jeśli **Background App Refresh** (Odświeżanie w tle) jest wyłączone w ustawieniach iPhone'a, masz około pół minuty.
- **Starsze wersje:** około pół minuty.

Jeśli zatrzyma to iOS albo ty, odpowiedź też się zatrzyma. To, co zostało już zapisane, zostaje. Gdy wrócisz, reszta może jeszcze dotrzeć. W przeciwnym razie Marinara informuje, że odpowiedź się urwała, i pokazuje **Retry** (Ponów).

Aby dostać powiadomienie, gdy odpowiedź jest gotowa:

1. Otwórz **Settings → General → Notifications**.
2. W sekcji **System notifications** (powiadomienia systemowe) włącz **Generation completions** (zakończenie generowania) w kolumnie **This app** (ta aplikacja). iOS zapyta, czy aplikacja może wysyłać ci powiadomienia.
3. Dotknij **Allow** (zezwól).

Powiadomienie podaje, kto napisał wiadomość, i zawiera tekst "Open Marinara to read it." Dotknij go, aby otworzyć aplikację. Jeśli powiadomienia nie są dozwolone, możesz nadal zezwolić na nie dla aplikacji Marinara Engine w ustawieniach iPhone'a, w sekcji **Notifications** (Powiadomienia).

Gdy aplikacja pokazuje aplikację Marinara z innego urządzenia, to urządzenie kończy odpowiedź niezależnie od tego, co robi iPhone. To powiadomienie dostajesz tylko wtedy, gdy odpowiedź jest gotowa w ciągu kilku sekund po wyjściu z aplikacji. Do dłuższych odpowiedzi użyj [powiadomień push](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

<a id="update-the-app"></a>

## Aktualizacja aplikacji

Aplikacja nie szuka nowych wersji sama. Gdy będzie w App Store, aktualizacje będą przychodzić stamtąd. Swoją wersję sprawdzisz w **Settings → Advanced → App version** (ustawienia, zaawansowane, wersja aplikacji).

> **Ostrzeżenie:** Nie usuwaj aplikacji, żeby ją zaktualizować. Razem z nią iOS usuwa twoje czaty i postacie.

Jeśli aplikacja jest połączona z innym urządzeniem, zaktualizuj aplikację Marinara także na nim. Zobacz [Aktualizacja aplikacji Marinara Engine](../UPGRADING.md).

<a id="try-a-pre-release-version"></a>

## Wypróbowanie wersji przedpremierowej

Kanał wydań to wersja Marinara, którą uruchamia aplikacja. Aplikacja z App Store, gdy Apple ją zatwierdzi, podąża za **Latest Stable**. Na iPhonie pozostałe kanały są dostępne jako buildy TestFlight, ponieważ aplikacja z App Store nie może pobrać nowej wersji samej siebie. TestFlight to aplikacja Apple do testowania aplikacji, zanim trafią do App Store.

| Kanał | Co to jest | Dołącz |
| --- | --- | --- |
| **Staging/UAT** | Następne wydanie w trakcie testów | [Staging/UAT w TestFlight](https://testflight.apple.com/join/j5NWcw7e) |
| **ui/kolacheee** | Wersja z innym układem i wyglądem. Codziennie dostaje zmiany ze **Staging/UAT** i ma też własne zmiany. | [ui/kolacheee w TestFlight](https://testflight.apple.com/join/dQFpkG5g) |

1. Zainstaluj **TestFlight** z App Store.
2. Otwórz na iPhonie link wybranego kanału i stuknij **Accept** (Akceptuj).
3. Stuknij **Install** (Zainstaluj) w TestFlight. Build TestFlight zastępuje aplikację, którą masz, a twoje dane zostają.

Dołącz tylko do jednego kanału. Przy dwóch TestFlight instaluje najnowszy build. Aby sprawdzić, którego kanału używasz, otwórz **Settings → Advanced → App Version** (Ustawienia → Zaawansowane → Serwer i aktualizacje) i znajdź **Release Channel** (kanał wydań). Aby wrócić do **Latest Stable**, zainstaluj Marinara Engine z App Store, gdy już tam będzie.

> **Ostrzeżenie:** Kanał może zapisać twoje dane w nowszym formacie przechowywania, którego wersja z App Store nie potrafi otworzyć. [Zachowaj kopię swoich danych](#keep-a-copy-of-your-data), zanim dołączysz.

<a id="keep-a-copy-of-your-data"></a>

## Kopia twoich danych

Dane są we własnej pamięci aplikacji. Aplikacja Pliki ich nie pokazuje, a iOS usuwa je, gdy usuniesz aplikację. Automatyczne kopie zapasowe są w tej samej pamięci, więc znikają razem z nią.

Własna kopia zapasowa iPhone'a, w iCloud lub na komputerze, obejmuje twoje dane. Żeby mieć kopię, którą możesz samodzielnie otworzyć i przenieść:

1. Otwórz **Settings → Data → Backup & restore** (ustawienia, dane, kopia zapasowa i przywracanie).
2. Dotknij **Download backup** (pobranie kopii zapasowej). Gdy plik ZIP jest gotowy, iOS pyta, gdzie go zapisać.
3. Wybierz folder w aplikacji Pliki, na przykład w iCloud Drive, i zapisz plik. Jeśli anulujesz, nic nie zostanie zapisane.

> **Ostrzeżenie:** Kopia zapasowa zawiera każdy czat i wszystkie postacie. Nigdy jej nie udostępniaj.

Kopia zapasowa zawiera też klucze API, ale zaszyfrowane i bez klucza, który je odblokowuje. Po imporcie wpisz klucze API ponownie.

### Przejście na nowego iPhone'a

Twoje dane przenosi też przesyłanie z iPhone'a na iPhone'a oraz kopia zapasowa całego iPhone'a. Najpierw zrób kopię zapasową przez **Download backup**, a starego iPhone'a zachowaj, dopóki nie zobaczysz swoich czatów na nowym. Na nowym iPhonie dwie rzeczy mogą wymagać twojego działania:

- **Klucze API.** Przechodzą przy przesyłaniu z iPhone'a na iPhone'a oraz z zaszyfrowaną kopią zapasową na komputerze. Kopia zapasowa w iCloud przywraca je tylko na iPhonie, na którym powstała. Na innym Marinara pokazuje **Some API keys are needed again** (Niektóre klucze API są znowu potrzebne) z nazwami kont.
- **Agenci.** **Agent organizer** (organizowanie agentów) pokazuje "Not downloaded on this device. Get it again to use it." (nie pobrano na to urządzenie). Pobierz ich ponownie. Ich dane nadal tam są.

<a id="move-your-data-over-from-another-marinara"></a>

## Przenoszenie danych z innej aplikacji Marinara

Dane przenosisz do aplikacji za pomocą pliku kopii zapasowej. Druga aplikacja Marinara zachowuje swoje dane, więc nic nie przepadnie, jeśli trzeba będzie zacząć od nowa.

Jeśli chcesz dalej korzystać z aplikacji Marinara na komputerze lub domowym serwerze, nie musisz niczego przenosić. [Połącz z nią aplikację](#connect-to-marinara-on-another-device), a zobaczysz te same czaty w obu miejscach. Dotyczy to także sytuacji, gdy do tej pory otwierasz aplikację Marinara w przeglądarce Safari lub z ikony na ekranie początkowym: twoje czaty są na urządzeniu, na którym działa Marinara.

Zanim zaczniesz, zwolnij trochę miejsca na iPhonie. Import potrzebuje więcej miejsca niż sam plik kopii zapasowej.

1. Na urządzeniu, na którym działa Marinara, poczekaj, aż skończy odpowiedzi i obrazy. Potem otwórz **Settings → Data → Backup & restore** i kliknij **Download backup**. Dostaniesz plik o nazwie `marinara-backup-` z datą. Na każdym innym urządzeniu Marinara najpierw prosi o sekret administratora. Zobacz [Kopia zapasowa i przywracanie danych](../data/backup-and-restore.md).
2. Umieść plik tam, gdzie pokaże go aplikacja Pliki na iPhonie, na przykład w iCloud Drive.
3. Otwórz aplikację i dotknij **Start Marinara Engine**. Przejdź do **Settings → Data → Backup & restore**, dotknij **Import profile (JSON/ZIP)** (import profilu JSON/ZIP) i wybierz plik. Aplikacja pokaże listę tego, co znalazła. Dotknij **Dane** (import) i poczekaj na komunikat **Profile import complete with warnings** (Import profilu zakończony z ostrzeżeniami). Ostrzeżenia wymieniają to, co zostało zaimportowane, ale jest wyłączone.
4. Wpisz ponownie klucze API, włącz to, czego chcesz używać, i zainstaluj ponownie swoich agentów.
5. Zanim usuniesz drugą aplikację Marinara, sprawdź, czy wszystko zostało zaimportowane. Przejrzyj czaty i obrazy. Potem otwórz plik kopii zapasowej na komputerze i przeczytaj w nim `RESTORE.txt`. Jeśli Marinara nie mogła odczytać jakiegoś pliku lub folderu, notatka kończy się ostrzeżeniem z jego nazwą, a ta część nie została zaimportowana. Gdy niczego nie brakuje, usuń plik kopii zapasowej albo przenieś go w bezpieczne miejsce. Może zawierać zapisane klucze API i plik, który je odblokowuje.

Jeśli to nie zadziałało:

- **Aplikacja informuje, że w pliku ZIP brakuje pliku zasobu.** Dotknij **Cancel** (anulowanie) i utwórz nową kopię zapasową. Jeśli aplikacja znowu wymienia ten sam plik, druga aplikacja Marinara nie potrafi go odczytać. Zaimportuj mimo to. Cała reszta zostanie zaimportowana.
- **`Import failed: ENOSPC: no space left on device`.** iPhone jest pełny. Zwolnij trochę miejsca, a potem zaimportuj ponownie.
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
- Rozszerzenia. Nie można ich włączyć, gdy Marinara działa na iPhonie, nawet jeśli napisała je dla ciebie Professor Mari. Marinara traktuje każde zaimportowane rozszerzenie jak rozszerzenie od kogoś innego.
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
4. W polu **Phone system** (system telefonu) aplikacja wpisuje iOS bez numeru wersji. Dopisz wersję, jeśli ją znasz.
5. Dotknij **Check before sending** (sprawdzenie przed wysłaniem). Aplikacja pokazuje wszystko, co zawiera zgłoszenie. Żeby coś zmienić lub usunąć, dotknij **Go back** (powrót).
6. Dotknij **Send** (wysłanie).

Jeśli się nie udało, aplikacja podaje powód i zachowuje wpisany tekst. Dotknij **Try again** (ponowna próba).

Zgłoszenie trafia do zespołu aplikacji Marinara na Discordzie i jest usuwane po 90 dniach. Nikt nie może na nie odpowiedzieć, bo nie zawiera danych kontaktowych. Jeśli chcesz dostać odpowiedź, napisz na adres marinara_spaghetti@proton.me.

Tak jak przy każdej otwieranej stronie internetowej, żądanie pokazuje też twój adres internetowy. Gdy aplikacja jest połączona z innym urządzeniem, widać też adres aplikacji Marinara na tym urządzeniu.

## Powiązane przewodniki

- [Instalacja aplikacji Marinara Engine](../INSTALLATION.md)
- [Aktualizacja aplikacji Marinara Engine](../UPGRADING.md)
- [Kopia zapasowa i przywracanie danych aplikacji Marinara](../data/backup-and-restore.md)
- [Dostęp zdalny: logowanie i lista dozwolonych adresów IP](../REMOTE_ACCESS.md)
