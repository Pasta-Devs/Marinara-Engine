# Przewodnik po PWA na iOS / iPadOS

Korzystaj z Marinara Engine na urządzeniu iPhone lub iPad bez instalowania aplikacji. W przeglądarce Safari otwierasz aplikację Marinara działającą na innym urządzeniu. Potem możesz zapisać ją na ekranie początkowym jako PWA. PWA (Progressive Web App) to strona internetowa otwierana we własnym oknie, jak aplikacja.

Żeby Marinara działała na samym iPhonie lub iPadzie, zobacz [aplikację na iPhone'a i iPada](iphone-app.md). Aplikacja jest w fazie testów i trafi do App Store, gdy Apple ją zatwierdzi.

## Gdzie działa serwer

Uruchom aplikację Marinara na jednym z tych urządzeń i pozostaw ją uruchomioną:

- Komputer z systemem Windows, macOS lub Linux z [aplikacją desktopową](desktop-app.md). Następnie wykonaj kroki z sekcji [Zezwalanie innym urządzeniom na połączenie](desktop-app.md#let-other-devices-connect).
- Serwer domowy lub komputer z [kontenerem Docker lub Podman](containers.md).
- Wcześniejsza instalacja: [Windows](windows.md), [macOS lub Linux](macos-linux.md) albo [Termux na systemie Android](android-termux.md).

[Aplikacja na system Android](android-app.md) i [aplikacja na iPhone'a i iPada](iphone-app.md) nie mogą obsługiwać innych urządzeń.

<a id="quick-path"></a>
<a id="connect-from-safari"></a>
<a id="find-the-address-yourself"></a>

## Otwieranie aplikacji Marinara w przeglądarce Safari

1. Na urządzeniu z serwerem wykonaj kroki z sekcji [Dostęp z telefonu lub tabletu](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet): ustaw logowanie i znajdź adres w **Settings → Advanced → Access** (Ustawienia → Zaawansowane → Serwer i aktualizacje → Dostęp). Jeśli nie ma tam adresu, zobacz [Samodzielne znalezienie adresu](../REMOTE_ACCESS.md#find-the-address-yourself).
2. Na urządzeniu iPhone lub iPad zeskanuj kod QR aparatem albo otwórz przeglądarkę **Safari** i przejdź pod ten adres, na przykład `http://192.168.1.42:7860`.
3. Zaloguj się nazwą użytkownika i hasłem serwera. Jeśli zamiast tego zobaczysz stronę konfiguracji, wpisz jednorazowy kod konfiguracji z logu serwera i wybierz nazwę użytkownika oraz hasło.

Wczyta się ekran główny aplikacji Marinara. Nie używaj adresu `127.0.0.1` na urządzeniu iPhone lub iPad. Ten adres oznacza sam iPhone. Aby połączyć się z innej sieci, użyj [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

Jeśli to nie zadziałało: sprawdź, czy serwer nadal działa i czy oba urządzenia są w tej samej sieci albo w sieci Tailscale. Sprawdź adres IP i port. Zobacz [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device).

<a id="add-to-home-screen"></a>

## Dodawanie do ekranu głównego

1. Otwórz serwer Marinara w przeglądarce **Safari**.
2. Dotknij przycisku udostępniania, czyli kwadratowej ikony ze strzałką skierowaną w górę.
3. Przewiń panel udostępniania w dół i dotknij opcji **Add to Home Screen** (dodanie do ekranu głównego).
4. Jeśli chcesz, zmień nazwę, a potem dotknij przycisku **Add** (dodaj).

Na ekranie głównym pojawi się ikona aplikacji Marinara. Dotknij jej, aby otworzyć aplikację Marinara we własnym oknie, bez paska adresu przeglądarki Safari.

## Użyj HTTPS, gdy aplikacja działa nieprawidłowo

PWA działa najlepiej przez HTTPS, czyli bezpieczne połączenie, którego adres zaczyna się od `https://`. Zwykły adres `http://` działa w przeglądarce Safari. Niektóre wersje systemów iOS i iPadOS ograniczają jednak aplikację z ekranu głównego pod zwykłym adresem `http://`. Jeśli tak się dzieje, udostępnij aplikację Marinara przez HTTPS albo zostaw ją jako zakładkę w przeglądarce Safari.

Samo narzędzie Tailscale nie zamienia adresu na HTTPS. Użyj konfiguracji Tailscale, która udostępnia HTTPS, albo poproś właściciela serwera o ustawienie aplikacji Marinara za HTTPS. Zobacz [Dostęp zdalny](../REMOTE_ACCESS.md#serving-over-https).

<a id="clearing-and-reinstalling-the-pwa"></a>
## Czyszczenie i ponowna instalacja aplikacji PWA

Przeglądarka Safari czasem trzyma starszą wersję aplikacji albo zapisana aplikacja się zacina. Zwykle pomaga ponowna instalacja. Czaty, postacie i ustawienia są na serwerze, więc ponowna instalacja ich nie usuwa.

1. Naciśnij i przytrzymaj ikonę aplikacji Marinara na ekranie głównym.
2. Dotknij opcji usunięcia aplikacji, a potem potwierdź.
3. Otwórz aplikację **Settings** (Ustawienia) na urządzeniu iPhone lub iPad.
4. Dotknij pozycji **Safari**. W nowszych wersjach systemów iOS i iPadOS może się ona kryć w sekcji **Apps**, a potem **Safari**.
5. Dotknij pozycji **Advanced**, a potem pozycji **Website Data**.
6. Znajdź wpis z adresem serwera Marinara. Jeśli go nie widać, dotknij opcji **Show All Sites**.
7. Przesuń palcem w lewo po tym wpisie i dotknij przycisku **Delete**.
8. Otwórz aplikację Marinara ponownie w przeglądarce **Safari** i jeszcze raz dodaj ją do ekranu głównego, wykonując kroki opisane wyżej.

## Rozwiązywanie problemów

**Strona nie wczytuje się w przeglądarce Safari.** Sprawdź, czy serwer działa, czy oba urządzenia są w tej samej sieci lub w sieci Tailscale oraz czy adres IP i port `7860` są poprawne. Zobacz [Dostęp zdalny](../REMOTE_ACCESS.md) i [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md).

**Safari po aktualizacji pokazuje stronę logowania lub konfiguracji.**

- Zaloguj się na `/login` nazwą użytkownika i hasłem serwera.
- Jeśli logowania nie ma, wpisz na stronie konfiguracji jednorazowy kod konfiguracji z logu serwera.
- Jeśli serwer nie wypisuje kodu, ustaw logowanie na urządzeniu z serwerem w **Settings → Advanced → Access**.
- Kod **403** może oznaczać, że twojego urządzenia iPhone nie ma na liście `IP_ALLOWLIST`. Tę listę zmienia właściciel serwera.
- PWA nie może zresetować logowania na serwerze. Właściciel serwera może je zresetować: zobacz [Opcja 1: Logowanie](../REMOTE_ACCESS.md#option-1-login-recommended).

Zobacz [Zablokowany dostęp po aktualizacji](../REMOTE_ACCESS.md#locked-out-after-updating).

**Safari wciąż pokazuje starą wersję.** Odśwież stronę. Jeśli nadal wygląda staro, zainstaluj PWA ponownie, wykonując kroki opisane wyżej.

**Aplikacja z ekranu głównego zamyka się lub robi się pusta podczas generowania.** Otwórz ją ponownie i wróć do czatu. Sprawny serwer pracuje dalej: odpowiedzi czatu i żądania obrazów agenta Illustrator nadal działają na serwerze, a ponownie otwarty czat odświeża się po ich zakończeniu. **Stop** nadal anuluje generowanie w wybranym czacie. Jeśli pusty ekran wraca, zgłoś to razem z kopią z sekcji Support diagnostics.

**Czerwony pasek ostrzega, że zapisy będą po cichu przepadać.** To ostrzeżenie serwera o zaufaniu sieciowym, a nie problem z urządzeniem iPhone lub iPad. Właściciel serwera musi uznać twój adres za zaufany. Zobacz [Dostęp zdalny](../REMOTE_ACCESS.md#why-is-my-save-blocked-csrf).

**Działania uprzywilejowane są blokowane.** Niektóre czynności serwisowe wymagają sekretu administratora (drugiego hasła) od właściciela serwera. Zapisz go na urządzeniu iPhone lub iPad w **Settings → Advanced → Server & updates → Admin access** (ustawienia, zaawansowane, serwer i aktualizacje, dostęp administracyjny). Zobacz [Dostęp zdalny](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).

## Powiązane przewodniki

- [Przewodnik instalacji aplikacji na iPhone'a i iPada](iphone-app.md)
- [Dostęp zdalny: logowanie i lista dozwolonych adresów IP](../REMOTE_ACCESS.md)
- [Najczęściej zadawane pytania](../FAQ.md)
- [Rozwiązywanie problemów w aplikacji Marinara Engine](../TROUBLESHOOTING.md)
- [Przewodnik instalacji na Android (Termux)](android-termux.md)
