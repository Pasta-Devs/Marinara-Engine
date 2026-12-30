# Przełączniki funkcji

Niektóre zachowania serwera są opcjonalne. Włączysz je w **Settings → Advanced → Features** (ustawienia, zaawansowane, funkcje). Każdy przełącznik zaczyna wyłączony.

Zmiany obowiązują od razu, bez restartu serwera ani odświeżania strony.

<a id="overview"></a>

## Przełączniki w skrócie

| Przełącznik | Klucz ustawienia | Domyślnie | Zmienna środowiskowa |
| --- | --- | --- | --- |
| **Reuse lorebook group picks** (Stabilne wybory lorebooka) | `stableLorebookGroupPicks` | Wyłączony | `LOREBOOK_STABLE_GROUP_WINNERS` |
| **Retry provider connection errors** (Ponawiaj nieudane wywołania dostawcy) | `providerRetry` | Wyłączony | `PROVIDER_RETRY_TRANSIENT_ERRORS` |
| **Lorebook and tool stats** (statystyki lorebooków i narzędzi) | `usageAndActivationStats` | Wyłączony | brak |
| **Keep deleted Conversation messages** (Odzyskuj usunięte wiadomości czatu) | `messageTrash` | Wyłączony | brak |
| **Wektory włączone dla nowych lorebooków** | `newLorebookVectors` | Wyłączony | `LOREBOOK_NEW_BOOK_VECTORS` |
| **Weighted shuffle** (losowanie ważone) | `weightedShuffle` | Wyłączony | brak |

Wyszukanie `features` w ustawieniach prowadzi do tej sekcji.

<a id="switches"></a>

## Przełączniki

<a id="stable-lorebook-picks"></a>

### Stabilne wybory lorebooka

Klucz: `stableLorebookGroupPicks`. Zmienna środowiskowa: `LOREBOOK_STABLE_GROUP_WINNERS`.

Włączony: grupa włączania lorebooka zachowuje tego samego zwycięzcę w czacie, dopóki pasujący kandydaci się nie zmieniają. Inne czaty i zestawy kandydatów mogą wybrać inaczej.

Wyłączony: zwycięzca jest losowany przy każdym generowaniu.

<a id="retry-failed-provider-calls"></a>

### Ponawiaj nieudane wywołania dostawcy

Klucz: `providerRetry`. Zmienna środowiskowa: `PROVIDER_RETRY_TRANSIENT_ERRORS`.

Włączony: odmowa lub nieosiągalność połączenia albo błąd bramy 502/503 są ponawiane najwyżej dwukrotnie po krótkim losowym opóźnieniu, tylko przed otrzymaniem jakiegokolwiek tekstu. 504 i zerwane połączenie nigdy nie są ponawiane. Jeśli połączenie ma fallback, Marinara nie ponawia próby i od razu korzysta z niego.

Wyłączony: ponawiane są tylko ograniczenia częstotliwości.

<a id="lorebook-and-tool-stats"></a>

### Statystyki lorebooków i narzędzi

Klucz: `usageAndActivationStats`. Bez zmiennej środowiskowej.

Włączony: po pomyślnym zapisaniu odpowiedzi Marinara rejestruje, które wpisy lorebooka zostały aktywowane, więc w edytorze lorebooka można sortować i filtrować wpisy według użycia. Tekst dodany funkcją **Kontynuuj** nie dodają zapisów aktywacji.

Marinara zlicza też, jak często jest wywoływane każde własne narzędzie i jak często wywołanie się nie udaje. Edytor narzędzia pokazuje te liczby i pięć ostatnich błędów. Zobacz [Jak narzędzie sprawdza się w twoich czatach](../extending/custom-tools.md#see-how-a-tool-does-in-your-chats).

Wyłączony: nic nie jest zapisywane, a edytor lorebooka i edytor narzędzia ukrywają swoje statystyki.

<a id="recover-deleted-chat-messages"></a>

### Odzyskuj usunięte wiadomości czatu

Klucz: `messageTrash`. Bez zmiennej środowiskowej.

Mimo swojej nazwy ten przełącznik obejmuje czaty Conversation i Roleplay.

Włączony: usunięte wiadomości czatu trafiają do zakładki **Trash** (kosz) w wyszukiwaniu czatu. Przywrócisz je tam przyciskiem **Restore** (przywrócenie) w ciągu 30 dni; potem są usuwane na dobre. Wiadomości z trybu Game i usunięcia przy cofaniu nadal są trwałe.

Wyłączony: usunięte wiadomości znikają od razu.

### Wektory włączone dla nowych lorebooków

Klucz: `newLorebookVectors`. Zmienna środowiskowa: `LOREBOOK_NEW_BOOK_VECTORS`.

Włączony: nowy lorebook ma włączoną opcję **Wektory**, więc jego wpisy można od razu wektoryzować i wyszukiwać po znaczeniu.

Wyłączony: nowy lorebook ma wyłączoną opcję **Wektory**. Słowa kluczowe nadal działają, a opcję **Wektory** możesz włączyć w lorebooku później.

Ten przełącznik ustawia tylko początkową wartość dla lorebooków tworzonych bez własnej wartości opcji **Wektory**: przez **Utwórz lorebook** (gdzie przełącznik jest widoczny, więc możesz go zmienić dla tego lorebooka), import plików bez własnego ustawienia oraz tworzenie przez tryb Game mode lub agenta Lorebook Keeper. Istniejące lorebooki zachowują własne ustawienie. Lorebooki tworzone przez asystentkę Professor Mari już mają na początku włączoną opcję **Wektory**.

<a id="weighted-shuffle"></a>

### Losowanie ważone

Klucz: `weightedShuffle`. Bez zmiennej środowiskowej.

Włączony: każdy model w puli Shuffle ma wagę, a model z wyższą wagą jest losowany częściej. Pola wag widać obok modeli na liście Shuffle w selektorze modeli czatu. Zobacz [Częstsze losowanie niektórych modeli](../connections/organizing-connections.md#pick-some-models-more-often).

Wyłączony: każdy model w puli ma taką samą szansę. Zapisane wagi zostają zachowane.

<a id="precedence"></a>

## Pierwszeństwo

1. **Zmienna środowiskowa.** Jeśli zmienna przełącznika jest ustawiona, ma pierwszeństwo przed zapisanym ustawieniem, niezależnie od tego, czy włącza funkcję, czy ją wyłącza. Settings pokazuje blokadę z nazwą zmiennej. Pusta wartość oznacza brak ustawienia.
2. **Zapisany przełącznik.** Wartość z **Settings → Advanced → Features**.
3. **Domyślna wartość.** Wyłączony.

| Zmienna | Steruje | Wartości |
| --- | --- | --- |
| `LOREBOOK_STABLE_GROUP_WINNERS` | Stabilne wybory lorebooka | `true`, `1`, `yes` lub `on` włączają. Każda inna wartość wyłącza. |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | Ponawiaj nieudane wywołania dostawcy | `true`, `1`, `yes` lub `on` włączają. Każda inna wartość wyłącza. |
| `LOREBOOK_NEW_BOOK_VECTORS` | Wektory włączone dla nowych lorebooków | `true`, `1`, `yes` lub `on` włączają. Każda inna wartość wyłącza. |

Zmienne są odczytywane przy każdej kontroli, więc zmiana `.env` nie wymaga restartu.

<a id="for-developers"></a>

## Dla programistów

<a id="where-the-settings-are-stored"></a>

Wszystkie przełączniki są zapisywane razem w ustawieniu aplikacji `features`, jako obiekt JSON wartości logicznych. Zapisywane są tylko odstępstwa od wartości domyślnej. Brak klucza, pusty obiekt lub nieczytelna wartość oznaczają domyślne zachowanie: wszystko wyłączone. Serwer trzyma kopię w pamięci, a dowolny zapis wiersza `features` od razu ją odświeża. API to `GET` oraz `PUT /api/app-settings/features`. `PUT` zastępuje cały obiekt i odrzuca nieznane klucze oraz wartości inne niż logiczne.

Rejestr to `packages/shared/src/schemas/feature-settings.schema.ts`: nazwy i wartości domyślne. Dodaj przełącznik do `FEATURE_SWITCH_NAMES`, `FEATURE_SWITCH_DEFAULTS` i `featureSettingsSchema`, nadaj etykietę i opis pod `settings.features.<key>` w angielskim katalogu (albo pod inną nazwą podaną w `TEXT_KEYS` w pliku `FeatureSwitchesSettings.tsx`), a potem dopisz go do `SERVER_SWITCHES` w `packages/client/src/components/panels/settings/FeatureSwitchesSettings.tsx`, aby pojawił się w Settings. Na serwerze sprawdzaj go przez `isFeatureEnabled("<key>")` z `packages/server/src/services/features/feature-settings.ts`. W kliencie używaj `useFeatureEnabled("<key>")` z `packages/client/src/hooks/use-feature-settings.ts`.

## Powiązane przewodniki

- [Przegląd ustawień](settings-overview.md)
- [Konfiguracja serwera](../CONFIGURATION.md#feature-switches)
- [Działania na wiadomości: edycja, usuwanie, swipe'y, ponowne generowanie](../chats/messages.md)
