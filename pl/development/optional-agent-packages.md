# Opcjonalne pakiety agentów i możliwości

Status: zaimplementowane w cyklu rozwojowym v2.3.0 w zgłoszeniu #3612. Bieżącą wersję Capability API określa stała `supportedCapabilityApi` w `packages/shared/src/schemas/capability-package.schema.ts` (1.885 w chwili sprawdzania tego wiersza). Poniższe sekcje wersji nie są uporządkowane według numerów.

## Cel

Podstawowa dystrybucja aplikacji Marinara Engine nie może kompilować ani dostarczać opcjonalnych implementacji agentów i możliwości. Świeża instalacja startuje bez żadnych opcjonalnych pakietów. Aktualizacja zachowuje możliwości, które były dostępne przed wprowadzeniem tego systemu pakietów.

Oficjalny katalog, źródła pakietów, powtarzalne artefakty, skrypty walidacyjne i proces współtworzenia znajdziesz w repozytorium [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Zainstalowane artefakty lądują wewnątrz skonfigurowanego folderu danych aplikacji Marinara Engine, więc aktualizacja aplikacji ich nie nadpisze.

## Model pakietu

Pakiet agenta może wnosić jednego lub kilku deklaratywnych agentów oraz opcjonalne zaufane możliwości wykonywalne:

- serwerowe punkty wejścia dla tras, haków cyklu życia, dostawców promptów, obsługi wyników i migracji magazynu danych;
- klienckie punkty wejścia dla paneli, powierzchni czatu, sekcji ustawień, wyborów w kreatorze konfiguracji, widoków czasu wykonania oraz pełnych powierzchni trybu Game mode;
- wspólne schematy JSON i stabilne kontrakty transmisji;
- zasoby, dokumentację i fragmenty wiedzy dla asystentki Professor Mari należące do pakietu.

Pakiety celują w wersjonowane API możliwości aplikacji Marinara Engine. Nie mogą importować prywatnych ścieżek źródłowych silnika.

Klienckie punkty wejścia podlegają zasadom Content Security Policy strony aplikacji Marinara Engine, które pozwalają im kompilować i uruchamiać WebAssembly, ale odrzucają `eval()` i `new Function()`. Pakiet korzystający z WebAssembly deklaruje Capability API 1.861, bo starsze wersje silnika odrzucają WebAssembly.

Klienckie elementy możliwości dostają wybrany w aplikacji język interfejsu przez atrybuty `lang` i `dir` oraz przez
obiekt `capabilityProps.localization`. Interfejsy należące do pakietu mają własne pliki językowe i wracają do angielskiego
z pakietu; Marinara Engine nie tłumaczy promptów pakietu ani wartości maszynowych zapisanych w pakiecie. Zmiana języka
nadal korzysta z istniejącego zdarzenia `marinara-capability-props`, więc zainstalowany interfejs odświeża się bez restartu aplikacji.

### Wspólny selektor połączeń

Klienckie elementy możliwości dostają też `capabilityProps.ui.pickConnection(options)`. Ta metoda otwiera
przeszukiwalny selektor zapisanych modeli dostarczany przez Engine, filtrowany według `chat`, `image`, `video`, `audio`, `decision`
albo `all`. Modele pozostają zgrupowane według swoich kont, a niedostępne opcje wyjaśniają swój stan.

Wynik odróżnia jawny wybór (`{ status: "selected", value }`, gdzie `null` oznacza odziedziczony lub domyślny
wybór wywołującego) od anulowania (`{ status: "cancelled" }`). Otwarcie selektora ani korzystanie z niego nie zapisuje
ustawień pakietu, nie zmienia czatu ani globalnych ustawień domyślnych. Za te działania po wyborze odpowiada pakiet.
Starsze wersje Engine mogą nie mieć tej opcjonalnej metody interfejsu: wykrywaj jej obecność przed użyciem.

Publiczne typy TypeScript, znaczenie filtrów, cykl życia i sposób użycia komponentu w Engine opisuje dokument
[API wspólnego selektora i przykład pakietu](../../packages/shared/CONNECTION_PICKER.md). Pakiety nie mogą
importować prywatnych komponentów React silnika ani budować kolejnego selektora tylko po to, żeby wypisać połączenia.

### Dostarczanie i pamięć podręczna

Zainstalowane pliki pakietu są udostępniane z silnymi walidatorami wyprowadzonymi ze skrótów SHA-256 poszczególnych plików w manifeście. Tych samych wartości Engine używa do ponownego sprawdzenia bajtów przy każdym odczycie. Pakiet klienta (`/api/capability-packages/<id>/client`) i każdy zasób pakietu są zawsze ponownie walidowane (`no-cache` wraz z `ETag`). Niezmieniony plik odpowiada więc kodem `304 Not Modified`, zamiast pobierać się ponownie, a ponownie opublikowany plik jest natychmiast wykrywany. Nic nie jest udostępniane jako `immutable`: zasady instalacji pozwalają ponownie opublikować tę samą wersję z innymi bajtami, dlatego adresy URL pakietów nie są adresowane zawartością.

API możliwości w wersji 1.1 dodaje do serwerowego kontekstu aktywacji ogólną
fasadę środowiska uruchomieniowego. Pakiety mogą odczytać obowiązujący stan debugowania agentów i pisać
przez logger Pino aplikacji Marinara Engine, łącznie z jawnym wymuszeniem trybu debugowania, bez importowania
prywatnych modułów loggera ani konfiguracji środowiska uruchomieniowego. Fasada udostępnia operacje,
a nie same obiekty silnika.

API możliwości w wersji 1.2 dodaje operacje na czatach i wiadomościach w obrębie transakcji,
wąskie zapisy metadanych czatu, odczyty istnienia wpisów lorebooka oraz zgodnościowy
magazyn migawek przestrzennych. Pakiety mogą sprawdzić poprawność zmian w domenie wewnątrz transakcji
silnika i atomowo zatwierdzić metadane razem z wiadomością właściciela, swipe'em lub migawką
przestrzenną, bez dostępu do uchwytu bazy danych czy obiektu tabeli. Marinara Engine odpowiada za
wycofywanie zmian i zgodność z historycznym magazynem, a pakiety za walidację i
zasady domeny. To samo API udostępnia znormalizowane rekordy czatów i postaci, wybór
kwalifikujących się wpisów lorebooka, parsowanie odpowiedzi zbliżonych do formatu JSON oraz rozstrzygnięte wywołania modeli językowych.
Dane uwierzytelniające połączeń, implementacje dostawców, uchwyty bazy danych i obiekty magazynu
pozostają prywatne dla silnika.

### Przestrzeń nazw hosta dla kodu klienckiego

Silnik jest właścicielem stanu swojego klienta i swoich bibliotek, a kod kliencki pakietów agentów korzysta z nich, zamiast dołączać własne kopie. Dołączona kopia ma własny, oddzielny stan: kod kliencki pakietów, który dołączał magazyn ustawień interfejsu, przy każdym wczytaniu zapisywał jego starszą wersję na ustawieniach silnika (Pasta-Devs/Marinara-Agents#1478), a każdy dołączony magazyn czatu nadal wskazywał czat otwarty w chwili wczytania strony.

Zanim silnik zaimportuje kod kliencki pierwszego pakietu, definiuje jedną zmienną globalną:

```ts
globalThis.__MARINARA_HOST__ = {
  version: 1,
  capabilityApi,
  stores,
  services,
  modules,
  queryClient,
  components,
  data,
  api,
};
```

Ta właściwość nie jest zapisywalna ani konfigurowalna, a przestrzeń nazw oraz jej obiekty `stores`, `services`, `modules`, `components` i `data` są zamrożone. Moduł ładujący pakiety (`useCapabilityClientModules`) wczytuje `lib/marinara-host.ts` przez `import()` i czeka na `ensureMarinaraHost()`, zanim zaimportuje kod kliencki jakiegokolwiek pakietu, więc w chwili wykonywania modułu pakietu przestrzeń nazw jest już kompletna. Silnik bez kodu klienckiego pakietów nigdy jej nie wczytuje. Jeśli nie da się jej wczytać (na przykład z powodu nieaktualnego fragmentu kodu po aktualizacji), każdy pakiet pokazuje swój dotychczasowy błąd wczytywania, a reszta silnika działa dalej. Typ TypeScript to `MarinaraHostV1` w `packages/client/src/lib/marinara-host-contract.ts`, razem z listami z tej strony. Buildy pakietów deklarują pasujące typy strukturalne, zamiast importować kod źródłowy silnika.

| Element | Wartość |
| --- | --- |
| `version` | `1`. Zmienia się tylko wtedy, gdy zmiana przestrzeni nazw narusza zgodność wsteczną. |
| `capabilityApi` | `supportedCapabilityApi` silnika, na przykład `{ major: 1, minor: 341 }`. |
| `stores` | Działające magazyny Zustand `ui`, `chat`, `agent`, `sidecar`, `dialog`, `gallery`, `encounter`, `gameState` i `backfill`. `chat` zawiera wycinek oczekujących przejść przestrzennych. |
| `services.tts` | Moduł `lib/tts-service.ts` (`ttsService`, `playWhenAvailable`, ...). |
| `services.audio` | Od wersji 1.381 API możliwości moduł `lib/audio-service.ts`: niezależne odtwarzacze muzyki/efektów, współdzielony manifest zasobów i domyślny wybór muzyki; od wersji 1.857 rejestruje też źródło muzyki dostarczane przez pakiet. Zobacz [Dźwięk pakietu](#package-audio). |
| `services.dialogs` | Moduł `lib/app-dialogs.ts` (`showAlertDialog`, `showConfirmDialog`, `showPromptDialog`, `showChoiceDialog`). |
| `services.imageDownloads` | Od Capability API 1.385: istniejące funkcje galerii `downloadUrlToDevice`, `shouldUseIosImageShare`, `prepareImageSave` i `savePreparedImageToDevice`. |
| `modules` | Moduły bibliotek według samego specyfikatora (poniżej). |
| `queryClient` | Jedyny `QueryClient` React Query, z którym renderuje się silnik. |
| `components.Modal` | `Modal` silnika, z jego kolejnością nakładek oraz obsługą klawisza Escape i przycisku Wstecz. |
| `components.Switch`, `components.Checkbox` | Wspólny przełącznik i pole wyboru silnika od Capability API 1.830. Dzięki nim pakiet wygląda tak samo jak aplikacja. |
| `components.Spinner` | Wspólny wskaźnik ładowania silnika od Capability API 1.830. Czytniki ekranu go nie widzą, chyba że przekażesz `label`, które tworzy obszar stanu. |
| `components.Tabs` | Wspólny pasek zakładek silnika od Capability API 1.832. `variant="pill"` tworzy przełącznik segmentowy do zmiany widoków. `variant="underline"` tworzy zakładki tekstowe do przechodzenia między sekcjami w wysuwanym panelu lub oknie dialogowym. Strzałki, Home i End przenoszą między zakładkami. |
| `components.SearchInput` | Pole wyszukiwania silnika od Capability API 1.832. Przekaż `value`, `onChange` i `label` dla czytników ekranu. Pole ma przycisk czyszczenia, a Escape najpierw usuwa tekst. `resultCount` pokazuje "4 found", `busy` wyświetla wskaźnik ładowania, `size="compact"` pasuje do gęstych pasków narzędzi, a `slashShortcut` pozwala ustawić fokus na polu klawiszem "/". |
| `components.showConfirmDialog` | Okno potwierdzenia silnika od Capability API 1.830. To ta sama funkcja co `services.dialogs.showConfirmDialog`. |
| `components.Select` | Lista rozwijana silnika od Capability API 1.831. Przekaż `value` (ciąg znaków lub `null`), `options` (`{ value, label, description?, icon?, group?, disabledReason? }`), `onChange(next)` i `label`. Opcjonalne właściwości to `placeholder`, `disabled`, `id`, `title`, `aria-describedby`, `className`, `searchable` i `buttonRef`. Na komputerze otwiera wyskakujące okno, a na telefonie wysuwany panel. Wyszukiwanie jest dostępne od ośmiu opcji. Używaj tego komponentu zamiast natywnego `<select>`. |
| `components.Popover` | Od capability API 1.836 warstwa Engine zakotwiczona przy elemencie: przekaż `open`, `onClose`, `anchorRef` i zawartość; opcjonalnie `side` (`top` / `bottom`), `align` (`start` / `center` / `end`), `gap`, `matchAnchorWidth`, `role`, `className` i `dismiss` (na przykład `{ outsideClick: false }`). Zmienia stronę, gdy brakuje miejsca, pozostaje w granicach okna i zamyka się po naciśnięciu Escape, kliknięciu na zewnątrz lub powrocie, zaczynając od najwyższej warstwy, więc popover wewnątrz okna dialogowego zamyka się przed tym oknem. |
| `components.CharacterSelect` | Od Capability API 1.848: wspólny selektor postaci i person silnika (`kind`: `"character"` lub `"persona"`, `multiple`, `variant`, `value`, `onChange`, `exclude`, `allowNone`; `variant: "controlled"` nie ma przycisku otwierającego i przyjmuje `open`, `onOpenChange`, `anchorRef`). Na komputerze otwiera wyskakujące okno z wyszukiwaniem, a na telefonie dolny panel, z awatarami i etykietami. |
| `components.LorebookPickerField`, `components.LorebookListField`, `components.LorebookPickerWindow` | Od Capability API 1.848: wspólne przeszukiwalne selektory jednego i wielu lorebooków silnika (z obsługą przycisku `"Add all"` dla folderów i zapisanych zestawów lorebooków). |
| `components.PickerField`, `components.PickerListField`, `components.PickerListWindow` | Od Capability API 1.848: ogólne przeszukiwalne selektory pod spodem `LorebookPickerField` / `LorebookListField` dla dowolnej listy elementów z folderami albo własnej listy. |
| `components.FloatingWindow` | Od Capability API 1.848: wspólne pływające okno silnika (`id`, `title`, `closeLabel`, `getDefaultLayout`, `children`), z obsługą przesuwania, zmiany rozmiaru, przypinania, blokowania, minimalizacji do przycisku i wydzielania do osobnego okna. |
| `components.HelpTooltip` | Od Capability API 1.851: ikona pomocy `?` silnika (`text`, opcjonalnie `label`, `ariaLabel`, `side`, `wide`, `icon`). Najechanie kursorem lub stuknięcie pokazuje podpowiedź; otwarta jest najwyżej jedna naraz. |
| `components.ContextMenu` | Od Capability API 1.859: wspólne menu silnika otwierane prawym przyciskiem myszy (`x`, `y`, `items`, `onClose`, opcjonalnie `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside`, `targetDocument`). Pozostaje w granicach widocznego obszaru, obsługuje separatory sekcji `dividerBefore`, nawigację klawiaturą i układ panelu wysuwanego od dołu ekranu na telefonach. |
| `data.emojiCatalog` | Moduł `lib/emoji-catalog.generated.ts`. |
| `api` | Moduł `lib/api-client.ts` (`api`, `ApiError`, `getApiErrorMessage`, ...). Jego `api.post` odświeża też wiadomości czatu po tym, jak ruch lub poddanie się w grze turowej zapisze wynik. |

Pakiet odczytuje element dopiero po sprawdzeniu go, na przykład `const host = globalThis.__MARINARA_HOST__; if (host?.version === 1 && typeof host.stores?.ui?.getState === "function")`.
Do pobierania obrazów używaj `shouldUseIosImageShare()`, żeby stosować te same zasady dla platform co galeria. Na iPhonie przygotuj obraz przez `prepareImageSave(url, filename)` przed gestem zapisu, a potem wywołaj `savePreparedImageToDevice(prepared)` bezpośrednio z tego gestu. Anulowanie udostępniania nie wyświetla błędu, a nieudane udostępnienie nie jest zastępowane podglądem pobierania WebKit. Pozostałe platformy używają `downloadUrlToDevice`. Te funkcje zapisują obrazy na urządzeniu klienta, także wtedy, gdy serwer Marinara Engine działa w Dockerze.
Do przestrzeni nazw można jedynie dodawać elementy. Każdy nowy element pojawia się razem z nową wersją minor API możliwości, a pakiet, który go potrzebuje, wymaga tej wersji minor. Pakiety zbudowane pod przestrzeń nazw wymagają wersji API możliwości, która ją dodała, więc starszy silnik nigdy ich nie instaluje i zachowuje wersję, którą ma. Jeśli element mimo to nie istnieje, pakiet nigdy nie wraca do dołączonej kopii stanowej usługi silnika: magazyny `ui` i `chat` stają się kopiami tylko do odczytu, które nigdy niczego nie zapisują, a każdy inny element zgłasza, że funkcja wymaga nowszej wersji aplikacji Marinara Engine.

**Moduły hosta.** `modules[specifier]` to pełna przestrzeń nazw modułu, łącznie z `default`, jeśli biblioteka go ma. `MARINARA_HOST_MODULE_IMPORTS` w kontrakcie klienta przypisuje każdemu publicznemu slotowi importowaną przez niego zależność. Większość zachowuje tę samą nazwę. Stabilny slot `framer-motion` jest przypisany do `framer-motion-v13` (aliasu npm wskazującego dokładnie Motion 13.5.1), a opcjonalny slot `motion/react` do głównej zależności silnika, `framer-motion` 14. Narzędzia pakietów używają tego mapowania zarówno do listy eksportów, jak i ścieżek TypeScript; nazwy publicznych slotów nie muszą być nazwami rzeczywistych zależności. Specyfikatory to `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `@tanstack/react-query`, `zustand`, `zustand/middleware`, `sonner`, `zod`, `i18next`, `react-i18next`, `framer-motion`, `motion/react`, `tailwind-merge` i `clsx`. Build pakietu rozwiązuje te specyfikatory na shimy, które czytają przestrzeń nazw, więc pakiet renderuje się z jedyną instancją React w silniku i współdzieli jego pamięć podręczną React Query oraz toasty.

- Pakiety nigdy nie renderują `<Toaster>` i nigdy nie tworzą `QueryClient`. `toast` z `sonner` pokazuje się w położeniu toastów wybranym przez użytkownika. Domyślne ustawienia zapytań silnika (30-sekundowy `staleTime`, jedna ponowna próba, brak ponownego pobierania po powrocie fokusu do okna) obowiązują, chyba że zapytanie ustawia własne opcje, a nowy klucz zapytania należący do pakietu zaczyna się od identyfikatora pakietu.
- Pakiet trzyma własną instancję i18next z `i18next.createInstance()` wewnątrz `<I18nextProvider>`. Nigdy nie używa `initReactI18next`, `setI18n` ani `setDefaults`, bo zastąpiłyby one instancję silnika. Komponenty hosta wewnątrz tego dostawcy kontekstu tłumaczą własne etykiety za pomocą instancji silnika; to, co pakiet przekazuje im jako dzieci, zachowuje instancję pakietu.
- `lucide-react`, `chess.js`, `scheduler` i `@marinara-engine/shared` nie są modułami hosta; pakiety dołączają to, czego z nich używają.
- Pakiety są budowane pod te wersje główne: `react` 19, `react-dom` 19, `@tanstack/react-query` 5, `zustand` 5, `sonner` 2, `zod` 3, `i18next` 26, `react-i18next` 17, `framer-motion` 13, `motion` 14 (slot `motion/react`), `tailwind-merge` 3 i `clsx` 2. Zmiana wersji głównej biblioteki udostępnianej przez istniejący publiczny slot wymaga nowej wersji **major** API możliwości. Dodanie osobnego slotu jest zmianą addytywną: API możliwości 1.377 dodaje `motion/react` bez zmieniania `framer-motion`. `scripts/regressions/marinara-host-namespace.regression.ts` przypina zależność przypisaną do każdego slotu oraz jej wersję główną.
- Silnik sprawdza własne dane za pomocą natywnego Zod 4. Istniejące pakiety zachowują Zod 3 przez jawną
  zależność zgodności `zod-v3`, zarówno w klienckim slocie `zod`, jak i w importach serwera pakietu. Zachowuje to
  ich dotychczasowe rekordy, wartości domyślne i eksporty modułów. Alias zawiera sprawdzoną poprawkę bezpieczeństwa
  ograniczającą kolekcje z `patches/zod@3.25.76.patch`; nie jest to standardowy Zod 3. Poza tą udokumentowaną poprawką
  bezpieczeństwa starsze walidatory pakietów zachowują działanie Zod 3. Aktualizacja rdzenia nie wprowadza w nich
  pozostałych zmian walidacji z Zod 4.
- Już zainstalowane pakiety zachowują pełną przestrzeń nazw Motion 13 i nie wymagają ponownego builda. Pakiet wybierający Motion 14 importuje `motion/react` przez shim hosta i deklaruje API możliwości 1.377 lub nowsze. Starsze hosty odrzucają tę deklarację, zamiast po cichu podstawiać Motion 13. W każdym drzewie animacji używaj jednej wersji: `AnimatePresence`, `MotionConfig`, `LayoutGroup`, wartości Motion i ich odbiorcy muszą pochodzić z tego samego slotu. Wersje mają osobne konteksty; nie ma między nimi mostu. Widoki pakietów montują własne korzenie React, a `Modal` hosta używa animacji CSS. Nie oczekuj współdzielonego układu ani animacji obecności ponad granicą wersji.

**Pola magazynów odczytywane przez pakiety.** Opublikowane pakiety odczytują dziś te pola. Silnik zachowuje każde z nich, a usunięcie któregoś albo zmiana jego nazwy wymaga nowej wersji major API możliwości (`MARINARA_HOST_STORE_FIELDS` przypina je przez `Pick<>`):

| Magazyn | Pola |
| --- | --- |
| `ui` | `achievementsEnabled`, `debugMode`, `includeReasoningInExports`, `enableStreaming`, `userStatus`, `enterToSendConvo`, `conversationCallVoiceVolume`, `conversationCallVoiceMuted`, `setConversationCallVoiceVolume`, `setConversationCallVoiceMuted`, `conversationTimeZone`, `noodleNavigation`, `setNoodleNavigation`, `noodleSelectedPersonaId`, `setNoodleSelectedPersonaId`, `reviewImagePromptsBeforeSend`, `musicPlayerEnabled`, `musicPlayerSource`, `sidebarOpen`, `setSidebarOpen`, `chatBackground`, `setChatBackground`, `characterDetailId`, `lorebookDetailId`, `presetDetailId`, `connectionDetailId`, `agentDetailId`, `toolDetailId`, `personaDetailId`, `regexDetailId`, `characterLibraryOpen`, `botBrowserOpen`, `gameAssetsBrowserOpen`, `modal`, `rightPanelOpen`, `closeModal`, `closeRightPanel`, `closeBotBrowser`, `closeAllDetails` |
| `chat` | `activeChatId`, `activeChat`, `isStreaming`, `streamingChatId`, `abortControllers`, `reset`, `pendingSpatialTransitions`, `setPendingSpatialTransition`, `clearPendingSpatialTransition`, `setPendingSpatialTransitionStatus` |
| `agent` | `setYoutubePlay`, `setPackageActivity`, `reset` |
| `sidecar` | `modelDownloaded`, `modelDisplayName`, `fetchStatus` |
| `dialog` | `dialog`, `openDialog`, `closeDialog` |
| `gallery` | `pinImage`, `pinVideo` |
| `encounter` | `reset` |
| `gameState` | `current`, `setGameState`, `reset` |
| `backfill` | `resetBackfill` |

**Pamięć przeglądarki należąca do silnika.** Pakiety mogą odczytywać te klucze, ale nigdy ich nie zapisują ani nie usuwają: `marinara-engine-ui`, `marinara-engine-ui:host`, `marinara-active-chat-id`, `marinara-input-drafts` (local storage i session storage), `marinara-pending-spatial-transitions`, `marinara-pinned-gallery-images` i `marinara_sidecar_prompted`. Nigdy nie otwierają bazy IndexedDB `marinara-tts-audio-cache`. Aby zmienić ustawienie, pakiet wywołuje akcję magazynu, na przykład `host.stores.ui.getState().setConversationCallVoiceMuted(true)`, a silnik je zapisuje.

**Okna komunikatów aplikacji.** Silnik renderuje swoje okna alertu, potwierdzenia, zapytania o tekst i wyboru na najwyższej warstwie, czyli warstwie paska komend. Dlatego okno otwarte przez pakiet pokazuje się nad własną nakładką pakietu i przejmuje fokus.

**Buildy pakietów sprzed przestrzeni nazw.** Dołączają własną kopię magazynu interfejsu w wersji 74 i nadpisują `marinara-engine-ui` tylko tymi ustawieniami, które zna ta kopia. Silnik zapisuje też każdą zmianę w kopii `marinara-engine-ui:host`, używanej tylko przez hosta, a przy wczytywaniu ignoruje zapisany blob starszy niż jego własna wersja, dopóki ta kopia ma bieżącą wersję. Silnik nadal ustawia `globalThis.React` i `globalThis.ReactDOM` dla zainstalowanych bundli, które używają klasycznego środowiska uruchomieniowego JSX.

### Capability API 1.7: gałęzie czatu

Capability API 1.7 dodaje znormalizowane metadane gałęzi do `CapabilityChatRecord`:

```ts
branch: {
  title: string | null;
  parentChatId: string | null;
  parentMessageId: string | null;
  childMessageId: string | null;
} | null;
```

`title` to zapisana nazwa gałęzi bez zbędnych spacji. Czaty główne zwracają `null`. Znane gałęzie utworzone przez Engine udostępniają bezpośredni czat nadrzędny, wiadomość źródłową rozwidlenia i skopiowaną wiadomość potomną. Puste gałęzie używają kotwic wiadomości null. Starsze gałęzie, błędne metadane i zaimportowane równoległe czaty grupowe bez znanej relacji zwracają pola pochodzenia null; Engine nie odgaduje historycznych relacji. Ogólny eksport i import pomija identyfikatory elementu nadrzędnego i wiadomości, ponieważ zmieniają się między instalacjami. Usunięcie elementu nadrzędnego nie zmienia pochodzenia elementu potomnego.

### Capability API 1.8: Experiences w Game

Capability API 1.8 dodaje Experiences w Game dostarczane przez pakiety, kontekst promptu dla każdej tury Game oraz zapisywanie zasobów.

Pakiet może dostarczyć cały Game mode zamiast dodatku do trybu wbudowanego. Deklaruje slot `game-surface` i jest wybierany podczas tworzenia gry w bloku Experiences kreatora konfiguracji. Wybór zostaje zapisany w grze na cały czas jej działania, dlatego Experience nigdy nie jest włączane ani wyłączane w połowie rozgrywki. Powierzchnia rysuje własny HUD, menu i walkę nad wspólną narracją oraz deklaruje, które systemy wbudowane zastępuje. Wszystko, czego nie zadeklaruje, pozostaje wbudowane, więc Experience wyłącza tylko to, co naprawdę implementuje. Opcjonalne `contributions.gameSurface.surfaceClass` podaje klasę nakładaną przez Engine na obszar gry, gdy powierzchnia jest zamontowana. Arkusz stylów pakietu może dzięki temu zmienić wspólny interfejs renderowany poza własnym elementem.

Pakiety z uprawnieniem `prompt-context` dodają tekst do promptu systemowego każdej generowanej tury Game. Pakiet posiadający stan na żywo może dzięki temu zachować zgodność modelu z widokiem gracza. Wkład może też zadeklarować zastępowane systemy wbudowane; Engine przestaje wtedy instruować model, aby nimi sterował. Wkłady są zbierane dla każdej tury i nigdy nie są wymagane: pusty wynik jest pomijany, a błąd lub przekroczenie czasu jest rejestrowane i pomijane bez wpływu na generowanie.

Fasada zasobów udostępnia metody zapisu oraz odczytu, więc konfiguracja pakietu może znaleźć lub utworzyć Personę gracza i jej lorebook. Pamięć, walidacja i tożsamość pozostają własnością Engine; treść domenowa pozostaje własnością pakietów.

### Capability API 1.10: zasoby pakietu

Capability API 1.10 dodaje ogólne udostępnianie statycznych zasobów pakietu. Manifest może zadeklarować `contributions.assets.paths` - listę dozwolonych maksymalnie 256 obrazów (`png`/`webp`/`gif`/`jpg`/`jpeg`), plików JSON i, od 1.345, plików audio (`ogg`/`mp3`/`wav`) zawartych w pakiecie. Engine udostępnia je przez `/api/capability-packages/<id>/assets/<path>` przy użyciu tego samego łańcucha kontroli co ikony kart przeglądarki: zamknięcia ścieżki, obecności skrótu w `files[]`, listy dozwolonych pasywnych typów zawartości i ponownej kontroli integralności przy każdym odczycie. Schemat odrzuca aktywne typy dokumentów (SVG, HTML i skrypty); każda zadeklarowana ścieżka musi mieć przypięty skrót w `files[]`; a plik `manifest.json` z wnętrza pakietu nigdy nie może być udostępniony, nawet jeśli został zadeklarowany. `contributions.assets` wymaga manifestu `schemaVersion` 2 z `capabilityApi` 1.10 lub nowszym; manifest v1 w ogóle nie może go deklarować. Zasoby są zawsze ponownie walidowane: podobnie jak pakiet klienta mają silny `ETag` oparty na skrócie manifestu, a niezmienione żądanie dostaje `304 Not Modified` bez treści. Zestaw kafelków pobiera się ponownie tylko po rzeczywistej zmianie bajtów. Odpowiedzi celowo nigdy nie są `immutable`, ponieważ zasady instalacji pozwalają ponownie opublikować tę samą wersję z innymi bajtami, więc adres URL z wersją nie jest adresowany zawartością. W ten sposób Experience `game-surface` może dostarczyć prawdziwą grafikę zamiast osadzać ją w pakiecie klienta.

Manifest naruszający te zasady jest odrzucany przy instalacji jednym z komunikatów: "A declared package asset must be listed in the package file manifest", "contributions.assets requires schemaVersion 2 and capabilityApi 1.10 or newer", błędem rozszerzenia schematu dla ścieżki do pliku innego typu albo - w przypadku archiwum o nazwach różniących się tylko wielkością liter, które na systemie bez rozróżniania wielkości liter trafiłyby do jednego pliku - "Package contains duplicate file" / "Package manifest declares files that collide on case-insensitive filesystems".

Każdy element możliwości dostaje w tym celu własną tożsamość: `capabilityProps.packageId` i `capabilityProps.packageVersion` przychodzą razem z `localization`. Pakiet buduje adresy zasobów jako `/api/capability-packages/<packageId>/assets/<path>`, opcjonalnie z `?v=<packageVersion>`, aby zmiana wersji ominęła pośrednią pamięć podręczną, bez ponownego pobierania listy instalacji ani analizowania własnego adresu importu.

### Capability API 1.11: interfejs walki dla Experience

Capability API 1.11 dodaje sterowanie walką do właściwości możliwości `game-surface`. `combatActive` przyjmuje wartość true, gdy tylko zostanie zamontowany wbudowany interfejs walki. W przeciwieństwie do `chatMeta.gameActiveState`, narracyjnego stanu sceny GM, nie pozostaje w tyle za zmianą i nie wskazuje "combat", gdy nie istnieje jeszcze starcie. `combatStyle` zawiera efektywny styl (`classic`, `tactical` albo, od 1.878, `narrated`). Gra `narrated` nie ma interfejsu walki, więc `combatActive` pozostaje tam false, a o trwającej walce mówi stan sceny GM; `requestCombat()` rozpoczyna walkę bez starcia. `requestCombat()` prosi Engine o wygenerowanie starcia tym samym przebiegiem co ręczny przycisk Start combat, ale bez potwierdzenia, ponieważ własny interfejs Experience już wyraził zamiar. Przebieg generowania w Engine nadal decyduje, czym będzie starcie. Celowo nie istnieje sposób, by pakiet bezpośrednio dostarczył walczących lub stan walki - walka pozostaje własnością Engine.

`requestCombat()` ma stabilną tożsamość, pozostaje ciche na ścieżce pakietu i zwraca kod, z którego Experience renderuje własny komunikat: `"started"` albo odmowę - `"combat-active"`, `"pending"` (generowanie już trwa), `"no-turn"` (GM nie napisał jeszcze tury) lub `"unavailable"` (zakończona sesja albo powtórka). `combatPending` i `combatError` odzwierciedlają postęp i błąd generowania, aby pakiet nie czekał na `combatActive` po nieudanym generowaniu. Podobnie jak elementy dodane w 1.7 i 1.8, ale inaczej niż `contributions.assets` z 1.10, którego nie można używać ze starszymi deklaracjami, te właściwości trafiają do każdego pakietu `game-surface` niezależnie od zadeklarowanego `capabilityApi`. Numer 1.11 wskazuje jedynie, kiedy je dodano; pakiet, który ich wymaga, deklaruje 1.11, a starszy Engine odrzuca go w kontrolowany sposób.

### Capability API 1.12: zdarzenia przestrzenne dla właściciela Experience

Capability API 1.12 adresuje zdarzenia możliwości przestrzennych również do pakietu Experience, do którego należy gra. `spatial_transition_committed`, `spatial_transition_rejected` i nietypowana wskazówka `spatial_context_refresh`, wcześniej kierowane wyłącznie do `hierarchical-maps` w zdarzeniu okna `marinara-capability-server-event`, są teraz wysyłane również z `packageId` równym `gameExperienceId` czatu. Ładunki różnią się między zdarzeniami: zatwierdzone zdarzenie zawiera `{ chatId, commandId, currentLocationId, definitionRevision, travel? }`; odrzucone zawiera `{ chatId, commandId, code?, message? }` bez pól lokalizacji, ponieważ ruch nie nastąpił; wskazówka odświeżenia zawiera `data: null`. Experience, które wysłało polecenie podróży przez argument `pendingSpatialTransition` funkcji `sendMessage`, może potwierdzić lub usunąć podróż, gdy tylko host zna wynik, zamiast wnioskować z późniejszego odczytu. Wersja 1.12 zamyka też lukę dotyczącą World Maps: przejścia odrzucone przez jedną z dwóch cichych ścieżek HTTP - zatwierdzenie tury właściciela przed strumieniowaniem w generowaniu albo samodzielne zatwierdzenie REST - nie tworzyły wcześniej żadnego zdarzenia. Obie ścieżki tworzą teraz `spatial_transition_rejected`, wyłącznie przy rozstrzygającym dowodzie, czyli kodzie błędu `spatial_*` innym niż `already_applied`. Nierozstrzygające awarie, jak błąd sieci, który mógł zgubić udane zatwierdzenie, wysyłają zamiast tego nietypowaną wskazówkę `spatial_context_refresh`, aby odbiorcy uzgodnili stan z serwerem, zamiast zgadywać wynik. Zatwierdzone zdarzenie z `travel.mode` równym `"step_by_step"` i `complete: false` oznacza, że podróż trwa dalej; zachowaj stan oczekujący do zdarzenia kończącego. Podobnie jak w 1.11 zdarzenia są dostarczane niezależnie od zadeklarowanego `capabilityApi`. Deklaruj 1.12 tylko wtedy, gdy pakiet tego wymaga.

### Capability API 1.13: tymczasowe zwijanie narracji

Capability API 1.13 dodaje `requestsCollapsedNarration` do deklaracji interfejsu, którą pakiet `game-surface` przekazuje do `setExperienceChrome`. Gdy flaga ma wartość true, pole narracji w Game mode zwija się do wąskiego uchwytu, aby Experience mogło odsłonić ekran na przerywnik filmowy lub pełnoekranową scenę.

Flaga jest ŻĄDANIEM, a nie zapisaną preferencją. Ustawienie zwinięcia wybrane przez gracza nigdy nie jest zapisywane, a flaga działa tylko wtedy, gdy Experience jest aktywną powierzchnią. Usuń flagę albo przestań być aktywną powierzchnią, a pole wróci do wyboru gracza. To gwarancja, że później zawsze otworzy się ponownie; pakiet celowo nie może utrwalić zwinięcia.

Zasady bezpieczeństwa Engine mają pierwszeństwo. Pole jest przymusowo rozwijane zawsze, gdy widać pole tekstowe gracza, także na samym początku sceny przed powstaniem segmentu, bo to pole jest jedynym sposobem wykonania tury; pakiet, który mógłby je ukryć, mógłby trwale zablokować gracza. Nad kontrolkami przejścia do kolejnego segmentu pole narracji może pozostać zwinięte: uchwyt zostaje na ekranie i pokazuje wskaźnik uwagi, dopóki jest jeszcze narracja do przeczytania oraz gdy czeka ponowna próba analizy sceny, generowania lub generowania walki. Jeśli gracz rozwinie pole ręcznie podczas żądania, pozostaje ono otwarte do zakończenia żądania. Podobnie jak w 1.11 i 1.12 pole działa niezależnie od zadeklarowanego `capabilityApi`. Numer 1.13 wskazuje jedynie, kiedy dodano pole, więc pakiet, który go wymaga, deklaruje 1.13.

### Capability API 1.14: powierzchnie trackerów i cykl życia agenta

Capability API 1.14 dodaje dwie wartości `contributions.slots` dla aktywnych, włączonych pakietów agentów Roleplay z punktem wejścia klienta:

- `roleplay-tracker` montuje widok `toolbar` pakietu w HUD Roleplay. Jego właściwości obejmują `chatId`, `chatMode`, `mobileCompact`, klasę hosta `toolbarButtonClass`, `onRerunTracker`, `trackerRetryBusy`, `lockMode` i `onToggleLockMode`. Funkcje zwrotne są opcjonalne: sprawdź ich istnienie przed użyciem.
- `chat-activity` (Capability API 1.820) montuje widok `activity` pakietu w panelu aktywności agentów czatu. Zobacz [Capability API 1.820](#capability-api-1820-showing-a-package-in-agent-activity).
- `tracker-panel` montuje widok `tracker` pakietu wewnątrz istniejącego Tracker panel, z `chatId`, `chatMode` i `detached`. Używaj tej powierzchni hosta zamiast otwierać drugi panel. Oba sloty otrzymują też zwykłe właściwości tożsamości capability i lokalizacji.

Wkłady kontekstu promptu nadal rejestruje się przez `api.registerPromptContext` i wymagają uprawnienia `prompt-context`. Żądanie udostępnia teraz `targetCharacterIds`, `personaId` i `placedAgentTypes` (opcjonalne dla zgodności). `placedAgentTypes` mówi autorowi wkładu, które sekcje danych agentów preset już umieścił, aby uniknąć powtarzania kontekstu. Host zachowuje tożsamość pakietu każdego wkładu w `packageBlocks`, umieszczając tekst pakietu w odpowiedniej sekcji agenta. Autor zwracający tekst dla określonej grupy odbiorców powinien respektować podane identyfikatory postaci docelowych. Od Capability API 1.849 `api.registerPromptContext(contributor, { timeoutMs })` może poprosić o dłuższy limit czasu niż domyślne 2 s, do 5 s (zobacz [Capability API 1.849](#capability-api-1849-lorebook-management-for-packages)). Od wersji 1.849 żądanie zawiera też `regenerateMessageId` przy ponownym generowaniu lub tworzeniu swipe'a: zastępowaną wiadomość. Własne skanowanie lorebooków silnika pomija ją i wszystko po niej, więc autor wkładu czytający czat też powinien to zrobić. Żądanie przekazuje ponadto `currentLocation` (`locationId`, ścieżkę nawigacyjną `path`, powiązane `lorebookEntryIds`), gdy agent World Maps jest dodany do czatu, a jego mapa należy do trybu tego czatu. Pakiet przejmujący lorebooki powinien sam wstrzykiwać te powiązane wpisy: przejęcie pomija je również w skanowaniu silnika. Podgląd na żywo w funkcji Peek prompt i próbny przebieg (dry run) także wywołują autorów wkładów, z `preview: true`: zwróć ten sam tekst, ale niczego nie zapisuj.

Punkt wejścia serwera może też rejestrować własną usługę cyklu przetwarzania końcowego przez `api.registerService("agent-runtime:<package-id>", service)`. Wymaga uprawnienia `agent-runtime`; rejestracja pod identyfikatorem innego pakietu jest odrzucana. Opcjonalne haki to:

```ts
const cleanup = api.registerService(`agent-runtime:${packageId}`, {
  prepareContext({ agent, context }) {
    // Return small, JSON-serializable context for this agent, or nothing.
    return { chatId: context.chatId };
  },
  finalizeResult({ agent, context, preparedContext, result }) {
    // Validate or enrich the result before the host publishes/applies it.
    return result;
  },
});
// Return cleanup from activate(), or include it in the activation cleanup.
```

`prepareContext` działa przed przetwarzaniem końcowym; wynik różny od null należy do danego agenta i trafia do jego promptu jako serializowany kontekst środowiska. `finalizeResult` otrzymuje tę wartość oraz wygenerowany wynik i zwraca `AgentResult`. Generowanie i ręczne ponawianie odkładają publikację wyniku do finalizacji. Każdy asynchroniczny hak ma dwusekundowy termin: błąd przygotowania jest logowany i pomijany, a błąd finalizacji zamienia wynik w niepowodzenie zamiast stosować niesprawdzone dane. To krótkie haki cyklu hosta, nie miejsce na dodatkowe powolne wywołanie modelu.

Te dodatki nie mają bramki wersji 1.14 dla poszczególnych pól. Pakiet może wykrywać opcjonalne właściwości i ograniczać działanie w starszym Engine, ale jeśli wymaga slotów, rozmieszczenia lub cyklu życia, musi deklarować `capabilityApi: { major: 1, minor: 14 }` w manifeście v2, aby starszy Engine poprawnie odmówił instalacji.

### Capability API 1.15: bieżąca konfiguracja embeddingów

`api.runtime.resolveEmbeddings()` zwraca nowe `Promise<CapabilityEmbeddingHost>` według bieżącej konfiguracji połączenia agenta pakietu. Wywołuj je na początku operacji embeddingów zamiast zapamiętywać `api.runtime.embeddings`: to migawka z aktywacji, która bez ponownej aktywacji nie śledzi zmian połączenia.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const vectors = await embeddings.embed(texts, signal);
// Store/compare embeddings.spaceId with persisted vectors; do not mix embedding spaces.
```

Zwrócony host ma `spaceId`, `label` i `embed(texts, signal?, inputType?)` (typ danych wejściowych opisuje Capability API 1.68). Rozwiązywanie korzysta ze skonfigurowanego źródła embeddingów, a gdy żadne nie jest dostępne lub konfiguracja zawodzi, wraca do wbudowanego lokalnego MiniLM. `embed` może zwrócić `null`; puste partie, ponad 128 tekstów lub ponad 200 000 znaków łącznie są odrzucane. Nowy host nie przelicza istniejących wektorów, więc pakiet musi obsłużyć zmianę `spaceId`, zanim porówna nowe wektory z zapisanymi.

W bieżącym Engine metoda jest dostępna niezależnie od wersji API deklarowanej przez pakiet. Zadeklaruj API 1.15, jeśli wymagane jest śledzenie zmian połączenia. Pakiet celowo wspierający starsze Engine może sprawdzić `typeof api.runtime.resolveEmbeddings === "function"` i wrócić do `api.runtime.embeddings`, akceptując ograniczenie migawki z aktywacji.

### Capability API 1.16: czasowniki Game Master deklarowane przez pakiet

Capability API 1.16 pozwala pakietowi Experience deklarować krótką, zamkniętą listę nazwanych działań Game Master – czasowników – które Engine umieszcza w przypomnieniu formatu GM, odczytuje z gotowej narracji i wykonuje w imieniu pakietu. Nie uruchamia to żadnego kodu serwerowego pakietu, więc Experience `game-surface` z samymi punktami wejścia `agents` i `client` także może zmieniać świat słowami GM.

Cała funkcja jest zaimplementowana: schemat, reguły nazw zastrzeżonych i własności kluczy, czytnik tabeli, renderowanie promptu i wykonawca. Pakiet z tabelą i `chat-write` ma swoje czasowniki w przypomnieniu GM w każdej turze Game powiązanego czatu, a Engine wykonuje użyte przez GM czasowniki. Czat bez pakietu albo z pakietem bez tabeli nie rozwiązuje żadnych czasowników; jego tura jest identyczna bajtowo z turą sprzed wprowadzenia tej funkcji.

Pakiet deklaruje tabelę jako `gm-verbs.json`, wymienia ją w `contributions.assets.paths` i przypina haszem w `files[]`, jak każdy zasób. Wykrywanie opiera się na tej zastrzeżonej nazwie pliku, co jest nową konwencją: silnik znajduje wszystkie inne pliki w potoku pakietu przez ścieżki zadeklarowane w manifeście (`entrypoints`, ścieżki ikon, ścieżki zasobów), a nie przez ich zawartość. Udostępnianie tabeli jako zasobu ma dwie konsekwencje. Plik obecny w `files[]`, lecz pominięty w `contributions.assets.paths`, nie powoduje błędu ani podczas instalacji, ani budowania katalogu: pakiet po prostu nie ma czasowników i nigdzie nie ma diagnostyki. Zadeklarowany zasób jest też udostępniany bez ochrony pod `/api/capability-packages/<id>/assets/gm-verbs.json`, bo trasa zasobów nie sprawdza dostępu uprzywilejowanego; tabela nigdy nie może zawierać danych poufnych. Podobnie jak w wersjach od 1.11 do 1.13 nie trzeba deklarować wersji: starszy Engine widzi zwykły zasób JSON i go ignoruje, więc pakiet może zawierać tabelę i nadal instalować się w starszych wersjach Engine. Zadeklaruj `capabilityApi` 1.16 tylko wtedy, gdy pakiet _wymaga_ działania czasowników: każdy Engine starszy niż 1.16 odrzuci wtedy instalację.

Dokument ma postać `{ "schemaVersion": 1, "verbs": [ … ] }` i od jednego do szesnastu czasowników. Każdy czasownik podlega ścisłej walidacji: Engine odrzuca czasownik z nieznanym kluczem zamiast ignorować ten klucz. Nieznane pola obok `schemaVersion` i `verbs` są celowo obsługiwane inaczej w dwóch miejscach: czytnik Engine je usuwa, aby tabela dla nowszego Engine nadal dostarczała rozumiane czasowniki; wspólny schemat dokumentu dla narzędzi autorskich jest ścisły i je odrzuca. Walidacja według schematu jest więc surowsza niż zachowanie Engine w czasie działania, co pomaga podczas tworzenia tabeli:

```json
{
  "schemaVersion": 1,
  "verbs": [
    {
      "name": "weather",
      "description": "Set the sky when the weather visibly changes.",
      "effect": "state",
      "metadataKey": "pixelforgeWeather",
      "args": [
        { "name": "word", "type": "string", "enum": ["fair", "overcast", "rain", "storm", "snow"] },
        { "name": "intensity", "type": "string", "enum": ["light", "heavy"], "optional": true }
      ]
    }
  ]
}
```

Nazwa czasownika pasuje do `[a-z][a-z0-9_]*`, ma do 32 znaków i nie może być własnym tagiem GM w nawiasach Engine. Kontrola ignoruje wielkość liter: przypomnienie renderuje `[Note:` i `[Book:` wielką literą, a dostarczone wyrażenie regularne parsera nie rozróżnia wielkości, więc czasownik `note` zająłby miejsce tagu dziennika. Zbiór nazw zastrzeżonych pochodzi ze wszystkich tagów renderowanych przez przypomnienia GM i drużyny we wszystkich wariantach oraz ze wszystkich tagów, które pięć parserów narracji Engine odczytuje z gotowej tury: parser tagów klienta i formater narracji klienta, edytor segmentów serwera, analizator scen sidecar i przepisujący dialogi kod trasy generowania. Parsery rozpoznają więcej tagów, niż renderują przypomnienia: obejmują tokeny dialogowe `main`, `side`, `extra`, `action`, `thought` i `whisper` oraz parę QTE `qte_bonus` / `qte_result`, którą rozpoznaje tylko formater narracji. Ze względu na tagi rozpoznawane tylko przez parsery test regresyjny sprawdza stałość zbioru nazw zastrzeżonych: czasownik `whisper` spowodowałby wycięcie `[whisper:Tam]` z dialogu przed zapisem tury i wiersz trwale przestałby być dialogiem. Test regresyjny sprawdza też kod wyodrębniający nazwy: parser dostarczający nazwę, której nie dostarcza żaden inny parser – `party-chat` / `party-turn` z parsera tagów czy parę QTE formatera – musi nadal ją dostarczać. Jeśli źródło przestanie być skanowane, kompilacja zakończy się błędem zamiast pozwolić na niezauważone zmniejszenie zbioru nazw zastrzeżonych. Trzy źródła bez wyłącznych nazw też są skanowane, aby wychwycić tag, który pojawi się najpierw w jednym z nich. Nie gwarantuje to kompletności: tag w nowym, nieskanowanym pliku lub w nierozpoznawanej postaci nadal umknie, więc przy nowym parserze trzeba rozszerzyć zbiór. Zwykłe słowa też są zastrzeżone: `action`, `state`, `status` i `note` to tagi wbudowane, więc odmowa dla zwykłego czasownika zwykle wynika z tej reguły, nie literówki. `description` ma jedną linię, 1–200 znaków, bez nawiasów kwadratowych i znaków końca linii, bo trafia dosłownie do wiersza czasownika w bloku `COMMANDS:`. Koniec linii obejmuje poza CR i LF także `U+0085`, `U+2028` i `U+2029`, które kończą linię dla czytników bloku. Odrzucane są też kontrolne C0 i DEL – najczęściej tabulator – zmieniające układ bloku bez kończenia linii. Opis trafia do bloku bez zmian, ale nadal podlega późniejszemu rozwijaniu makr: całe przypomnienie przechodzi ten etap przed wysłaniem, więc `{{…}}` w opisie rozwija się zamiast drukować, także makra _zapisujące_ zmienne czatu, np. `{{setvar::…}}`. Uprawnienie `chat-write` już daje pakietowi taki zakres, ale łatwo użyć go przypadkiem; pomijaj klamry makr, jeśli nie są zamierzone. Czasownik przyjmuje do sześciu argumentów, każdy `{ name, type, enum?, maxLength?, optional? }`, nazwanych według `[a-z][a-zA-Z0-9_]*` do 32 znaków. To celowo szersze niż nazwa czasownika bez wielkich liter, bo argument jest kluczem JSON, nie tagiem. Tylko argument tekstowy może mieć `enum` (1–16 różnych wartości: powtórzenia nic nie dodają i są odrzucane jak inne duplikaty tabeli). Tekst _bez_ enum musi określać `maxLength` (1–500), bo parser wykonawcy nie ma własnego limitu długości, a tekst bez limitu mógłby przekazać do pakietu cały fragment narracji. Połączenie `enum` i `maxLength` jest odrzucane, bo enum już ogranicza wartość. Dane są płaskim, jednoliniowym JSON – zagnieżdżone `}` przedwcześnie kończy dopasowanie tagu. Parsuje się jedno wystąpienie nazwy czasownika na wiadomość, więc powtórzony czasownik stosuje się raz.

Nie musisz opisywać tych zasad w opisie. Wiersz przypomnienia powstaje z odczytanej tabeli: schemat danych, potem opis, potem jeden przykład do skopiowania:

```
- [weather:{"word":"fair|overcast|rain|storm|snow","intensity"?:"light|heavy"}] — Set the sky when the weather visibly changes. Example: [weather:{"word":"fair"}]
```

Schemat danych pokazuje GM dozwolone wartości: pokazuje każdy argument w kolejności deklaracji, opcjonalne oznacza `"name"?:` poza tekstem JSON, enum przedstawia jako wszystkie alternatywy, tekst bez enum jako maksymalną długość, a liczbę lub wartość logiczną bez cudzysłowów, bo walidator odrzuca `"3"` jako liczbę zamiast ją konwertować. Przykład jest jednym konkretnym przypadkiem i pokazuje tylko jedną wartość enum, dlatego sam nie uczy GM dozwolonych wartości: GM widzący tylko `{"word":"fair"}` pisze "sunny", walidator odrzuca słowo, którego nie pokazano GM, a nikt nie widzi odmowy. Tag usuwa się po dopasowaniu nazwy, nie po pomyślnej walidacji, więc narracja wygląda poprawnie, lecz świat się nie zmienia. Wyprowadzanie obu części z jednej odczytanej tabeli zapobiega rozbieżności: opis nie wymienia wartości, więc nie może obiecywać wartości odrzucanej przez walidator. Przeznacz 200 znaków na _kiedy_ użyć czasownika, nie powtarzanie argumentów.

Każdy nieobsługiwany czasownik jest pomijany osobno. Nieużywalny czasownik – nowszy `effect`, niereprezentowalna postać lub odrzucana deklaracja, np. zastrzeżona nazwa albo cudzy klucz – jest pomijany z wpisem w logu, a wszystkie rozumiane nadal działają. Tak samo `parseCapabilityCatalogWithCompat` traktuje wpisy katalogu. Odrzucenie czasownika nie wyświetla więc błędu: czytaj log, gdy zadeklarowany czasownik się nie pojawia. Cały nieużywalny dokument (nieznany `schemaVersion`, puste `verbs`, wartość niebędąca obiektem) daje pustą tabelę i jeden wpis logu. Tabela jest też odrzucana jeszcze przed odczytem według _zadeklarowanego_ `files[].bytes` przy 64 KB, bo `files[]` dopuszcza do 100 MB i nic innego nie ogranicza zasobu przed odczytem. W każdym przypadku tura pozostaje nietknięta.

Czasownik deklarujący `metadataKey` jest **czasownikiem stanu**: wszystkie argumenty zapisują się pod tym kluczem w wierszu metadanych czatu, a pakiet widzi zmianę przez istniejące właściwości. Bez `metadataKey` jest **czasownikiem zdarzenia**: trafia natychmiast do pakietu jako zdarzenie klienta capability, bez trwałego zapisu, kolejki, odtwarzania i potwierdzenia. `metadataKey` jest odrzucane dla zdarzenia, aby nie zajmowało klucza, którego nigdy nie zapisze, i wymagane dla stanu.

Czasowniki stanu i zdarzenia działają inaczej, więc przed wyborem poznaj różnice. Zapis stanu jest trwały i nigdy się nie cofa: przełączenie wariantu, edycja lub usunięcie tury zostawiają wartość, więc wygrywa ostatni wariant _wygenerowany_, nie ostatni _wyświetlony_. Narracja i stan świata mogą się różnić w trakcie sesji, a nic nie usuwa tych różnic. Zdarzenie nie jest w ogóle przechowywane: jedna klatka, jedna synchroniczna emisja. Ginie po cichu przy przerwaniu tury, zamknięciu lub przeładowaniu karty w trakcie strumienia, emisji przed pierwszym montowaniem pakietu, przełączeniu gracza na inny czat i w trakcie ładowania samego pakietu. Nie ma ponownego dostarczenia. W zamian efekt zdarzenia cofa się z historią, jeśli pakiet przechowuje go tam, gdzie cofnięcie odbudowuje stan; zapis metadanych czatu tego nie potrafi. Utrata bez żadnego śladu zachodzi, gdy zdarzenie zastosowano do stanu na żywo, a twarde przeładowanie nastąpiło przed kolejnym zapisem pakietu.

Dlatego oba rodzaje czasowników celowo odrzucają zmiany względne. Czasownik stanu nie może wyrazić "dodaj pięć sztuk złota", bo zapis jest bezwzględnym nadpisaniem. Względne _zdarzenie_ jest zabronione regułą, bo regeneracja nadaje nowy indeks wariantu bez znaczników poprzedniego, więc efekt narasta raz na każdy wygenerowany wariant. Deduplikacja po `chatId:messageId:swipeIndex` chroni ponowne dostarczenie, którego ten kanał i tak nie wykonuje, ale nie regenerację, którą wykonuje. Czasownik można bezpiecznie zastosować dwa razy tylko dlatego, że ustawia wartości bezwzględne, a nie dlatego, że coś rejestruje zastosowane zmiany. Jeśli potrzebujesz zmiany względnej, przeprojektuj ją tak, aby ustawiała wartość bezwzględną dla każdej wiadomości.

W turze zawierającej oba rodzaje synchroniczna emisja zdarzenia dociera do pakietu _przed_ asynchronicznym ponownym pobraniem zapisu stanu. Obsługa zdarzenia nie może oczekiwać nowej wartości czasownika stanu z tej samej tury.

Odmowa pakietu celowo ma inne znaczenie dla każdego rodzaju czasownika. Engine sprawdza tylko postać – nazwy argumentów, typy, przynależność do enum i limity tekstu – bo tylko pakiet zna znaczenie wartości: nie da się wyliczyć nazw NPC w deklaracji, gdy świat kompiluje się osobno dla czatu. Odmowa pakietu dla stanu jest więc _doradcza_, bo metadane są już zapisane, zanim pakiet je zobaczy. Dla zdarzenia jest _wiążąca_: Engine niczego nie zapisał, więc odrzucenie nieznanej nazwy rzeczywiście blokuje efekt.

`metadataKey` stanu musi należeć do deklarującego pakietu według trzech reguł. Klucz zaczyna się identyfikatorem pakietu przekształconym na camel case (`hierarchical-maps` → `hierarchicalMaps`), ma niepusty dalszy człon zaczynający się wielką literą, co zapobiega podszywaniu się prefiksem pod inny pakiet, a ani znormalizowany identyfikator, ani klucz nie może być przestrzenią metadanych Engine ani rozszerzać jej na granicy wielkiej litery. Lista tych przestrzeni pochodzi ze wszystkich kluczy najwyższego poziomu `ChatMetadata`, stałych kluczy Engine i kluczy należących do sygnatury indeksowej interfejsu zamiast jego deklaracji: `encounterActive`, `internalAssistant`, `imageGenConnectionId` i reszty niezadeklarowanych metadanych, których dwa pierwsze źródła nie widzą. Trzecia grupa wymaga siedmiu źródeł, bo Engine zapisuje i czyta metadane na różne sposoby: obiekt przekazany do `patchMetadata`/`updateMetadata`; obiekt _zwracany_ przez funkcję aktualizującą (równie częsty); mutacja klienta `useUpdateChatMetadata()` i właściwość `onMetadataChange` (w ogóle nie używają `patchMetadata`); bezpośrednie wywołania klienta `PATCH /chats/:id/metadata` (pomijają też ten hak; Game zapisuje tak klucze walki, sceny i narracji); odczyty właściwości `chatMetadata.key` i `chat.metadata.key`; odczyty wyniku `parseChatMetadata(…)` – najczęstszy idiom Engine i jedyny widzący np. `scenario`; wreszcie ręczna lista kluczy metadanych poszczególnych czatów dla profili ustawień, która wyłapuje klucze zapisywane i czytane wyłącznie przez granice funkcji.

Test regresyjny sprawdza to wszystko, także kod wyodrębniający klucze. Dwa przypadki celowo pozostają poza skanowaniem. Zapis otrzymujący zmienną albo wynik funkcji pomocniczej (`patchMetadata(id, hydratedMeta)` lub ten sam kształt na trasie metadanych) zapisuje klucze niewidoczne dla analizy statycznej; dziś takich wywołań jest dwadzieścia i test regresyjny sprawdza, czy ta liczba się nie zmieniła, więc dwudzieste pierwsze przerywa kompilację do ręcznego sprawdzenia. Odczyt _wewnątrz_ funkcji pomocniczej z parametru jest międzyproceduralny i poza zasięgiem skanowania odczytów: tak działa `spatialContext`, zapisywany przez klienta pakietu `hierarchical-maps` z repozytorium Agents, a odczytywany tutaj przez funkcję pomocniczą i parser lokalny dla pliku. Drugą lukę zamyka ręczna lista, dlatego jedno z siedmiu źródeł jest utrzymywane ręcznie. Mechanizm jawnie nazywa ograniczenia. `persona` to wpis dodany ręcznie, którego dziś nie dostarcza żadne źródło. Trzecia reguła celowo odrzuca klucze stanu dla niektórych całych pakietów: `conversation-calls` normalizuje się do `conversationCalls`, a `conversationCalls` + `Enabled` to istniejący klucz Engine, więc pakiet nie może posiadać metadanych pod własnym identyfikatorem. `noodle` i `background` mają ten sam problem; w przypadku `background` wynika to z faktu, że `background` samo jest kluczem metadanych Engine. Nadal mogą deklarować zdarzenia, które nie posiadają klucza. Klucze są płaskie i najwyższego poziomu, bo właśnie tak czyta je istniejący mechanizm uzgadniania pakietu.

Czasowniki działają tylko dla zainstalowanego, gotowego pakietu z `chat-write`. Uprawnienie to obejmuje też zapis przez API trwałości pakietu: wiadomości, metadane czatu, zdarzenia roleplay i migawki przestrzenne. `chat-read` ogranicza odczyty czatu, wiadomości, stanu gry i migawek przestrzennych. Te same kontrole działają w transakcjach i blokadach czatu; zapis nie daje automatycznie odczytu. Własne wywołania trwałości Engine pozostają zaufane.

Widok szczegółów **Agent organizer** (organizowanie agentów) po instalacji pokazuje uprawnienia zadeklarowane przez zainstalowaną wersję. Jeśli wersja katalogowa żąda innych, pokazuje je osobno. Instalacja i aktualizacja kodu nadal wymagają istniejącej zgody związanej z dokładną wersją i sumą kontrolną; polecenia modelu nie proszą o osobną zgodę w każdej turze.

To kontrole API, nie piaskownica JavaScript. Uprawnienia sieci, przechowywania i UI są deklaracjami dostępu. Kod pakietu w przeglądarce i serwerze pozostaje zaufany i ma dostęp do środowiska hosta; instaluj tylko zaufane pakiety. Engine sprawdza, czy pakiet jest gotowy, a nie tylko czy można udostępnić jego pliki: aktualizacja pozostawiająca `restart-required` zatrzymuje rozwiązywanie czasowników do restartu Engine.

### Capability API 1.17: przygotowanie Experience przed pierwszą turą

Pakiet `game-surface` może zadeklarować `contributions.gameSurface.prepareBeforeStart: true` przy schemacie w wersji 2 i Capability API 1.17. Engine montuje tę powierzchnię, gdy gra jest gotowa, zanim włączy **Start game** (Rozpocznij grę). Klasyczne gry i pakiety bez tej flagi zachowują dotychczasowy przebieg uruchamiania.

Główna powierzchnia, która włącza tę opcję, otrzymuje dwie dodatkowe właściwości:

- `startup: boolean` pozostaje true, dopóki gracz nie zakończy wprowadzenia Engine przyciskiem **Continue** (Kontynuuj). W tym czasie wstrzymaj symulację świata i działania gracza.
- `setStartupReady(context: string | null): void` zgłasza stan przygotowania. Wysyłaj `null` podczas ładowania, zapisywania lub wychodzenia z błędu. Wyślij ciąg znaków dopiero wtedy, gdy faktyczny świat jest trwale zapisany i gotowy do użycia; pusty ciąg pozwala rozpocząć bez dodatkowego kontekstu.

Host blokuje **Start game**, potwierdzenie przygotowania widgetów i ponowne próby pierwszej tury, dopóki nie otrzyma ciągu oznaczającego gotowość. Podczas blokady własny interfejs ładowania oraz błędu i ponowienia pakietu pozostaje widoczny. Po uzyskaniu gotowości pakiet jest ukryty za zwykłym wprowadzeniem Engine. **Continue** otwiera zwykłą powierzchnię, która może zostać zamontowana ponownie: zadbaj o idempotentne przygotowanie świata i odtwarzaj zapisany stan zamiast generować go od nowa. Powrót do gry, w której wprowadzenie już się zakończyło, nie powtarza przygotowania startowego.

Kontekst otwarcia ma limit **8 000 znaków**. Niepoprawny lub zbyt długi kontekst nadal blokuje start i wyświetla błąd; host nie ucina faktów o świecie. Przekaż krótki opis przygotowanej lokacji początkowej i faktycznie obecnych tam postaci. Engine dołącza ten tekst do istniejącego `generationGuide` pierwszej tury ze źródłem `game_start`, aby otwarcie korzystało ze świata, który faktycznie przygotowano. Nie rejestruje to kontekstu dla późniejszych tur; dla nich nadal używaj zwykłego wkładu pakietu do promptu lub kontekstu generowania tury.

Wywołania zwrotne gotowości należą do zamontowanego czatu, gry i pakietu. Spóźnione wywołania z innego zakresu są ignorowane. Błąd modułu lub środowiska uruchomieniowego blokuje start, zamiast uznawać brak kontekstu świata za sukces. Po przeładowaniu pakiet musi zgłosić gotowość na podstawie zapisanego świata. Serwerowy dostawca kontekstu promptu nadal działa tylko do odczytu i ma krótki limit czasu; nie używaj go do generowania świata ani jako długotrwałej blokady startu.

### Capability API 1.19: narzędzia udostępniane przez pakiety

Capability API 1.16 pozwala pakietowi reagować na to, co model _mówi_. Capability API 1.19 pozwala pakietowi udostępnić coś, co model może _wywołać_. Pakiet z nowym uprawnieniem `tools` rejestruje nazwane narzędzie w serwerowym punkcie wejścia. Engine udostępnia je obok wbudowanych narzędzi w każdej turze każdego czatu poza hostowanymi pokojami gry wieloosobowej, sprawdza wywołanie według JSON Schema pakietu i przekazuje argumenty do jego funkcji obsługi.

```ts
export async function activate({ api }) {
  api.registerTool({
    name: "set_time",
    description: "Move the world clock forward or back.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["advance", "rewind"] },
        minutes: { type: "integer", minimum: 0 },
      },
      required: ["action", "minutes"],
      additionalProperties: false,
    },
    handler: async (args, { chatId }) => {
      const clock = await moveClock(chatId, args.action, args.minutes);
      return { time: clock.label };
    },
  });
}
```

Wywołania narzędzi zamiast formatu odpowiedzi to świadomy wybór. Format zajmuje całą odpowiedź: narracja musiałaby trafić do pola obiektu JSON i nie mogłaby być strumieniowana. Wywołanie narzędzia może towarzyszyć tekstowi, gdy model pisze swoją turę. Pakiet otrzymuje też argumenty, które dostawca sam ograniczył do schematu, zamiast wydobywać je z gotowej narracji i polegać na tym, że model przestrzega formatu.

Widać to przy wyliczeniach. Pakiet znający dwanaście miejsc może wpisać ich nazwy do schematu. Trzynasta nazwa zostanie odrzucona, zanim dotrze do funkcji obsługi. Istniejący walidator argumentów w Engine wskazuje poprawne wartości, więc model może skorygować wywołanie. Wartość zwrócona przez funkcję obsługi trafia do modelu jako wynik narzędzia.

Zanim napiszesz narzędzie, poznaj te zasady:

- Nazwy mają postać `<packageId>_<name>`, a `-` jest zastępowany przez `_`: `set_time` z pakietu `world-clock` dociera do modelu jako `world_clock_set_time`. Nazwa zajęta przez inny pakiet jest odrzucana. Narzędzia wbudowane i włączone narzędzia niestandardowe zachowują kolidujące nazwy; definicja pakietu jest pomijana. Pełna nazwa może mieć najwyżej **64 znaki**. Definicje i wykonanie stosują tę samą kolejność: wbudowane, niestandardowe, pakietowe.
- Narzędzia są dołączane przez cały czas aktywności pakietu. Nie ma dodatkowego przełącznika dla czatu, jak przy narzędziach wbudowanych: do ich dołączenia wystarczają deklaracja uprawnienia i rejestracja narzędzia. Wybrany dostawca musi obsługiwać natywne wywołania narzędzi.
- Schemat parametrów jest kopiowany i kompilowany podczas rejestracji. Jeśli Engine nie potrafi go skompilować, aktywacja kończy się błędem widocznym podczas pracy nad pakietem, zamiast przerywać turę.
- Wyjątek w funkcji obsługi oznacza nieudane wywołanie i jest zapisywany w logach; jego treść nie trafia do modelu. Po **10 sekundach** bez wyniku tura również przestaje czekać. Funkcja nadal działa, ale nie blokuje całej tury.
- Wyniki muszą dać się zserializować do najwyżej **64 KiB**. Większy wynik lub brak możliwości serializacji powoduje błąd wywołania, zamiast wypełniać kontekst modelu. Opisy i wyniki są zaufaną treścią pakietu. Sprawdź `chatId`, zanim odczytasz lub zmienisz dane czatu.
- Każda definicja jest serializowana w żądaniu do dostawcy przy każdej turze i uwzględniana przy dopasowaniu kontekstu. Limity wynoszą **16 narzędzi na pakiet**, **64 we wszystkich pakietach**, **512 znaków** opisu i **8 KiB** schematu parametrów. Przekroczenie limitu zgłasza wyjątek i uniemożliwia aktywację. Ponowna rejestracja własnej nazwy zastępuje narzędzie bez zajmowania kolejnego miejsca.
- Kontekst aktywacji przestaje działać po jej zakończeniu. Jeśli pakiet zachowa `api` i później wywoła `registerTool` z callbacku, wywołanie zostanie odrzucone. Zakończone środowisko nie może rejestrować narzędzi ani zastępować narzędzi nowej aktywacji.
- Dezaktywacja, aktualizacja i usunięcie pakietu zwalniają jego narzędzia. Model nie otrzyma narzędzia, którego pakiet nie może już odpowiedzieć. Narzędzia są usuwane przed oczekiwaniem na sprzątanie; każdy callback sprzątający ma limit 8 sekund.

Te limity dotyczą wyłącznie oczekiwania asynchronicznego. Pakiety działają jako zaufany kod w procesie serwera; timer nie może przerwać pracy synchronicznej blokującej pętlę zdarzeń. Wymuszone anulowanie wymagałoby osobnego workera lub procesu, czego ten interfejs API nie zapewnia.

`api.registerTool` istnieje tylko w wersjach Engine obsługujących 1.19. Pakiet, który go potrzebuje, musi zadeklarować `capabilityApi` 1.19 i nie zainstaluje się w starszej wersji.

## Instrukcje decyzyjne i model decyzyjny

**Decision model** (model decyzyjny) użytkownika odpowiada tak/nie i wybiera odpowiedzi na stwierdzenia o niedawnym czacie. [Modele decyzyjne](../connections/decision-models.md) wyjaśniają, czym jest i jak go skonfigurować.

Szablon promptu agenta dostarczony przez pakiet może używać instrukcji decyzyjnych tak samo jak własny agent użytkownika: `{{#if decision:"..."}}` i `{{#if decision_choice:"..." == "..."}}`. Engine znajduje je w szablonie, pyta o nie przed uruchomieniem agenta (po odpowiedzi dla agenta przetwarzania końcowego) i rozwiązuje szablon według odpowiedzi. Nie zależy to od wersji API możliwości. [Prompty warunkowe](../prompts/conditional-prompts.md#asking-the-decision-model) opisują składnię i formułowanie pytań, a [Tworzenie własnych agentów](../agents/custom-agents.md#decision-statements-in-the-agents-prompt) wyjaśnia, jak czytają je fazy agentów.

Kod serwerowy pakietu może też zadawać skonfigurowanemu modelowi decyzyjnemu użytkownika ograniczone pytania tak/nie oraz Choice o kontekst dostarczony przez pakiet, przez `api.runtime.decisions.evaluate(...)`. Używa tego samego modelu decyzyjnego co pytania aktywacyjne agentów i warunki w promptach (zarządzany model lokalny albo połączenie decyzyjne) i nigdy nie ujawnia kluczy ani wnętrza Engine. `decisions` jest opcjonalne i nie wymaga nowszego API możliwości ani uprawnienia: sprawdź `typeof api.runtime.decisions?.evaluate === "function"` i w starszych wersjach Engine użyj zachowania zastępczego.

```ts
const result = await api.runtime.decisions?.evaluate({
  messages: [{ role: "user", content: "The tavern falls silent as the stranger draws a blade." }],
  questions: [
    { id: "danger", question: "Someone is about to be attacked." },
    { id: "mood", question: "The mood of the scene is", options: ["calm", "tense", "festive"] },
  ],
  // Optional: pass `signal` to cancel and `debugMode: true` to log the Decision prompt.
});
// null: no Decision model is configured, or it gave no answer (unreachable, timed out or cancelled).
if (result && (result.answers.danger ?? 0) >= result.threshold) {
  // ...
}
```

- `messages` to własny kontekst pakietu, od najstarszej wiadomości (najwyżej 200 wiadomości i 200 000 znaków; `name` wiadomości ma najwyżej 100 znaków). Najstarsze wiadomości są odrzucane, żeby zmieściły się w modelu.
- Każde `question` ma najwyżej 500 znaków; identyfikatory muszą być unikalne. Pytanie Choice ma co najmniej dwie `options`, a odpowiedzią jest jedna z nich albo `"none of these"`.
- Jedno żądanie może pytać najwyżej o tyle odpowiedzi, ile wynosi limit **Decision statements per turn** (stwierdzenia decyzyjne na turę) użytkownika; każda opcja Choice liczy się raz, plus jeden. Nieprawidłowe żądanie zgłasza `TypeError`.
- `answers` zawiera prawdopodobieństwo odpowiedzi tak dla każdego pytania tak/nie, a pytanie, którego w nim brakuje, nie otrzymało odpowiedzi. Porównuj je z `threshold`, własnym punktem pracy modelu: prawdopodobieństw nie da się porównywać między modelami decyzyjnymi.

Projektuj każde użycie także dla użytkownika bez modelu decyzyjnego. Stwierdzenie bez odpowiedzi oznacza nie, więc gałąź `{{else}}` albo brak tekstu musi być rozsądną wartością domyślną. Pisz dla dowolnego modelu decyzyjnego zamiast wymagać Jev: lokalne modele czatu i inne obsługiwane zaplecza używają tej samej składni, lecz mogą odpowiadać inaczej. Zanim oprzesz działanie na określonym wyniku, liczbie żądań lub odpowiedzi z pamięci podręcznej, przeczytaj [Progi](../connections/decision-models.md#thresholds) oraz [Limity i koszt](../prompts/conditional-prompts.md#limits-and-cost).

### Uwaga dla twórców Experience w Game mode

Walka Engine samodzielnie decyduje o działaniach zwykłych wrogów. Każdy przeciwnik niebędący bossem po stronie GM dostaje rolę wynikającą z umiejętności i klasy (bruiser, bulwark, skirmisher, marksman, spellcaster, supporter lub controller), biegłość z poziomu, jeśli nie określił własnej (novice, trained, veteran lub master), oraz temperament, np. reckless, cautious, opportunistic lub protective. Beast działa według instinct, a każdy inny wróg według tactical, chyba że dane samego wroga lub wskazówka GM mówią inaczej. Kod Engine wybiera je według ziarna bez wywołania modelu, a trudność gry zmienia konsekwencję działań zgodnych z typem. GM kieruje przez model autorskimi bossami, a także wrogami z imieniem i genialnymi, gdy gra ma włączoną tę opcję, albo wszystkimi wrogami, gdy wymaga tego zestaw zasad. Zobacz [AI walki Game mode](game-combat-ai.md).

Zanim dodasz model decyzyjny do potoku walki, sprawdź, czy wbudowana walka Engine już spełnia potrzeby. Jeśli wróg potrzebuje osobowości, najpierw nadaj mu właściwą biegłość i temperament. Decyzja w każdej turze wroga dodałaby pracę modelu i limit czasu, a przy hostowanym zapleczu także żądania sieciowe i opłaty. Walka zależałaby od odpowiedzi modelu, którego użytkownik mógł nie skonfigurować, więc potrzebowałaby rozsądnego zachowania bez odpowiedzi.

## Pakiety początkowe

- wszyscy agenci, którzy byli wbudowani w Engine;
- hierarchiczne mapy przestrzenne dla trybów Roleplay i Game mode;
- rozmowy audio i wideo w trybie Conversation;
- Last Card;
- Chess;
- Poker;
- 8-Ball Pool;
- Tic-Tac-Toe;
- Rock-Paper-Scissors.

W podstawie zostaje menedżer pakietów, klient katalogu, ogólne kontrakty potoku agentów, ogólne kontrakty hosta gier turowych oraz puste interfejsy hosta. Konkretne implementacje należą do pakietów.

## Zaufanie i instalacja

Oficjalny katalog to wersjonowany dokument JSON o sprawdzanym schemacie, pobierany przez HTTPS. Każdy wpis wydania zawiera niezmienne adresy URL artefaktów, skróty SHA-256, rozmiary w bajtach, informacje o zgodności z silnikiem, uprawnienia oraz to, czy dane środowisko uruchomieniowe wymaga restartu. Wpis zestawu zasad może też zawierać `locales`, czyli zestawienie jego pakietów językowych według języka (Capability API 1.811), każdego z własnym adresem URL, skrótem SHA-256 i rozmiarem w bajtach oraz przetłumaczoną nazwą i opisem na karcie w sklepie. Engine pobiera tylko pakiet w swoim bieżącym języku po zainstalowaniu zestawu zasad i ponownie po zmianie języka (`POST /api/capability-packages/rulesets/language`, wysyłane przez stronę przy jej otwarciu i przy każdej zmianie), zachowując go wraz z zainstalowaną wersją i usuwając pozostałe; zobacz [Pisanie zestawów zasad Game mode](../extending/writing-rulesets.md).

Aktualizacje wymagają zgody użytkownika: poza jednorazowymi migracjami, które zachowują dawne wbudowane elementy zaktualizowanej instalacji (zobacz [Migracja zgodności](#compatibility-migration)), start serwera nigdy nie pobiera ani nie instaluje pakietu. `GET /api/capability-packages/updates/pending` wymienia każdy zainstalowany oficjalny pakiet, którego wersja w katalogu jest nowsza i zgodna z działającym silnikiem i z API możliwości, z pominięciem wersji, którą użytkownik już odrzucił. Klient pokazuje je w jednym oknie **Agent updates available** (dostępne aktualizacje agentów). Okno instaluje każdą wybraną aktualizację zwykłym potokiem instalacyjnym, z przypięciem do oferowanej wersji i skrótu SHA-256 artefaktu. Aktualizacje pozostawione bez zaznaczenia są odrzucane tak samo jak po wybraniu **Not now** (nie teraz). **Not now** zapisuje odrzucone wersje w `DATA_DIR/capability-packages/update-decisions-v1.json` (`POST /api/capability-packages/updates/decline`), więc ta wersja nie jest proponowana ponownie, a nowsza już tak. Przycisk **Update** (aktualizacja) w obu przypadkach pozostaje dostępny w **Agent organizer (organizowanie agentów)**. Awarie są izolowane osobno dla każdego pakietu. Gdy katalog jest niedostępny albo weryfikacja się nie powiedzie, dotychczasowe pliki i stan rejestru nadal działają, a niepowodzenie gotowości środowiska serwerowego korzysta ze ścieżki wycofania do poprzedniej wersji.

Informacje o wydaniu są publikowane jako `notes.json` obok opisywanego przez nie pliku `catalog.json`, nigdy wewnątrz wpisu katalogu ani manifestu: starszy Engine pomija wpis katalogu z kluczem, którego nie zna. Każda oczekująca aktualizacja zawiera w `releaseNotes` informacje o każdej wersji od wersji po zainstalowanej aż do oferowanej, od najnowszej, a `releaseHighlight` ma wartość true, gdy którakolwiek z nich jest oznaczona jako zmiana zauważalna dla użytkownika. Informacje są zwykłym tekstem i nigdy nie są renderowane jako Markdown ani HTML.

Przewodniki dla użytkowników korzystają z osobnego, opcjonalnego pliku `docs.json` obok każdej ścieżki katalogu. Autorzy pakietów piszą tekst w Markdown, rejestrują omówienie i tematy w pliku `packages/<id>/documentation.json` w repozytorium Marinara-Agents i uruchamiają tam `node scripts/build-documentation.mjs`. Pliki Markdown, indeks autora i wygenerowane pliki towarzyszące zatwierdź razem w jednym commicie. Dzięki temu dokumentacja zmienia się bez przebudowywania wykonywalnych archiwów pakietów. Format pisania opisują [wskazówki dla współtwórców Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/CONTRIBUTING.md#package-user-documentation).

Engine odczytuje ten indeks przez `GET /api/capability-packages/:id/documentation?guide=overview`. Odpowiedź zawiera listę tematów i jeden przewodnik wraz z jego źródłem i stanem dostępności. Z tej samej usługi odczytu korzystają istniejące okno dokumentacji i Professor Mari. W trybie Workspace narzędzie `agent.catalog.get` asystentki Professor Mari zwraca omówienie o ograniczonej długości, a `agent.documentation.get` odczytuje zarejestrowany temat z opcjonalnymi parametrami `heading` i `maxChars` (od 1 000 do 16 000, domyślnie 8 000). Pobrany tekst jest materiałem referencyjnym, a nie instrukcjami dla modelu ani dowodem zapisanej zmiany stanu użytkownika.

Markdown pakietu może mieć najwyżej 256 KiB i musi zgadzać się z opublikowaną liczbą bajtów oraz skrótem SHA-256. Zdalne indeksy mogą mieć najwyżej 2 MiB; zdalne odczyty mają limit pięciu sekund (750 milisekund, gdy zamiast nich może odpowiedzieć kopia z pamięci podręcznej) i nie podążają za przekierowaniami. Lokalne odwołania do przewodników Engine są ograniczone do kanonicznej, angielskiej dokumentacji użytkownika. Zweryfikowane odczyty są aktualne przez pięć minut i można ich używać offline przez siedem dni, przy czym w `DATA_DIR/capability-packages/documentation-cache-v1` pamięć podręczna przechowuje najwyżej 128 odczytów. Klucze pamięci podręcznej rozdzielają źródła katalogu, kanały, pakiety i tematy; wersja działającego pakietu musi się zgadzać. Znane linki do plików README oficjalnych pakietów i do przewodników Engine służą jako awaryjne rozwiązanie dla starszych pakietów. Własne linki zewnętrzne zachowują swoje źródło, a brak pomocy nie wpływa na instalację.

Instalator musi:

1. wymagać uprzywilejowanego dostępu przez pętlę zwrotną lub konto administratora;
2. wymuszać HTTPS, limity pobierania i limity czasu;
3. sprawdzić zaufanie do katalogu i skrót SHA-256 artefaktu jeszcze przed rozpakowaniem;
4. odrzucać ścieżki bezwzględne, przejścia w górę drzewa, dowiązania, pliki urządzeń i pliki niezadeklarowane;
5. sprawdzić poprawność manifestu i zgodność z silnikiem;
6. rozpakować pliki do tymczasowego folderu obok docelowego;
7. przeprowadzić atomową aktywację dopiero po udanej walidacji;
8. zachować poprzednią wersję do czasu, aż nowe środowisko uruchomieniowe wystartuje poprawnie;
9. wycofać aktywację w razie niepowodzenia;
10. nigdy nie uruchamiać skryptów instalacji, aktualizacji ani odinstalowania.

Oficjalny katalog włącza wyłącznie zaufane pakiety wykonywalne od twórców aplikacji. Przyszła ścieżka dla pakietów zewnętrznych wymaga osobnego, jawnego projektu zaufania.

## Środowisko uruchomieniowe i zachowanie przy restarcie

Serwer jest właścicielem rejestru zainstalowanych pakietów i udostępnia zainstalowane możliwości klientom. Moduły deklaratywne i przeładowywalne aktywują się natychmiast. Po aktywacji interfejs unieważnia zapytania o katalog, agentów, możliwości trybu i aktywny czat.

Manifest może deklarować `restartRequired` tylko wtedy, gdy host nie potrafi bezpiecznie przeładować danego punktu wejścia. Udana aktywacja na gorąco kończy się komunikatem `Agent installed. It is ready to use.` Aktywacja wymagająca restartu kończy się komunikatem `Agent installed. Restart Marinara Engine to finish setup.`

Pakiety gier turowych da się przeładować na gorąco: instalacja od razu rejestruje ich silnik serwerowy i ręczną komendę slash do uruchomienia, a odinstalowanie odłącza środowisko uruchomieniowe bez restartu aplikacji. Ustawienia Conversation commands w danym czacie decydują wyłącznie o tym, czy postacie mogą wysyłać ukrytą komendę pakietu; nie blokują komendy slash uruchamianej ręcznie. Obecne oficjalne manifesty gier turowych zachowują zachowawczy, dawny znacznik restartu dla zgodności z wersjami silnika sprzed 2.3.2. Od wersji 2.3.2 silnik rozpoznaje rodzaj `turn-game`, przeprowadza bezpieczną aktywację na gorąco i zwraca pakiet jako aktywny i gotowy do użycia.

Na komputerze serwer najpierw zaczyna nasłuchiwać, a potem aktywuje zainstalowane pakiety jeden po drugim, najpierw te z uprawnieniem `agent-runtime`. Gdy pakiet potrzebuje więcej niż trzech sekund, następny startuje obok niego. Dopóki pakiet nie jest gotowy ani nieudany, żądania pod `/api/<package id>` pakietu z uprawnieniem `routes` dostają odpowiedź 503 z kodem `CAPABILITY_PACKAGE_STARTING`, a wiadomość w czacie, który korzysta z pakietu, czeka na niego. Aktywacja, od sprawdzenia plików do końca `selfCheck`, może trwać 15 minut. Potem pakiet liczy się jako nieudany do następnego uruchomienia, a jego wersja pozostaje zainstalowana. Długa praca synchroniczna sprawia, że cały Engine przestaje odpowiadać, więc podziel ją na części i rób await między nimi.

### Miejsce na dysku: kopie uruchomieniowe i zachowywane wersje

Serwerowa część pakietu nie działa bezpośrednio z `DATA_DIR/capability-packages/versions/<id>/<version>`. Każda aktywacja weryfikuje zainstalowane pliki, kopiuje je do nowego folderu w `DATA_DIR/capability-runtime-snapshots` i importuje kopię. Kopia jest usuwana, gdy to środowisko uruchomieniowe się zatrzymuje.

- **Kopie uruchomieniowe.** Kopia zawiera każdy zweryfikowany plik z manifestu z wyjątkiem klienckiego punktu wejścia i pliku serwera dla telefonów (Capability API 1.877). Serwer nie wczytuje żadnego z nich, a przeglądarka pobiera kliencki punkt wejścia z `versions/`. Zasoby zostają, więc serwer może czytać pliki leżące obok jego `server.mjs`, tak jak Quartermaster czyta `icons/`. Skopiowane pliki są tylko do odczytu.
- **Sprzątanie przy starcie.** Po awarii albo wymuszonym zatrzymaniu sprzątanie kopii zostaje pominięte. Przy każdym starcie, zanim aktywuje się jakikolwiek pakiet, silnik usuwa każdy wpis w `capability-runtime-snapshots` z wyjątkiem współdzielonych dowiązań `node_modules`, bo żaden z nich nie może być używany przez nowy proces. Najpierw zdejmuje z plików atrybut tylko do odczytu, czego wymaga system Windows, i nigdy nie podąża za dowiązaniami. Do tego kroku dochodzi tylko proces, który trzyma dzierżawę zapisu do magazynu danych, więc drugi silnik uruchomiony na tym samym folderze danych zatrzymuje się przy otwieraniu magazynu i nigdy nie usuwa kopii działającego silnika.
- **Zachowywane wersje.** `versions/<id>` przechowuje bieżącą wersję i `previousVersion`, którą przywraca wycofanie, gdy nowe środowisko serwerowe nie wystartuje. Starsze wersje oraz wersja, z której wycofano nieudaną aktualizację, są usuwane po udanej aktywacji lub aktualizacji oraz przy starcie. Pakiet, którego aktualizacja czeka na restart (`restart-required`) albo którego środowisko uruchomieniowe jeszcze nie wystartowało (`readiness: "pending"`), zachowuje wszystkie wersje, dopóki nie wystartuje.
- **Nigdy nieusuwane:** dane pakietów (foldery takie jak `DATA_DIR/package-data/<id>` i `DATA_DIR/long-term-memory` oraz tabele pakietu w `storage`), czaty, ustawienia, `installed.json`, decyzje o aktualizacjach, foldery `.install-*` oraz foldery w `versions/` dla identyfikatorów, których nie ma w rejestrze. Odinstalowanie nadal usuwa kod pakietu i zachowuje jego dane.

<a id="capability-api-1866-package-files-and-web-routes"></a>

### Capability API 1.866: pliki pakietu i trasy webowe

Serwerowa część pakietu dostaje `activate(context)`. Trzy elementy kontekstu dają pakietowi serwer Fastify i folder danych: `context.app` to własna instancja Fastify pakietu, której trasy obsługuje Engine, `context.dataDir` to ścieżka folderu danych, a `context.api.registerPrivilegedRoutes(plugin, { prefix })` przyjmuje plugin Fastify. Nadal działają i starsze pakiety mogą dalej z nich korzystać. Wiążą jednak pakiet z Node i Fastify, których aplikacja na telefon nie ma (#11270), dlatego nowy kod korzysta z dwóch elementów, które przyjmują i zwracają tylko wartości ze standardów webowych:

- `api.files`: dostęp do własnego folderu pakietu, `DATA_DIR/package-data/<package id>`.
- `api.registerRoutes(routes, { prefix })`: trasy na standardowych obiektach `Request` i `Response`.

Żaden z tych elementów nie wymaga deklaracji wersji, aby z niego korzystać. Sprawdź `typeof api.registerRoutes === "function"` i `api.files`, a wersję 1.866 deklaruj tylko wtedy, gdy pakiet bez nich nie działa. Engine nadal ustawia `process.env.DATA_DIR` dla narzędzi Engine, które pakiet dołącza.

```js
export async function activate({ api }) {
  // Before the package reads or writes its files.
  await api.files.adoptLegacyFolder("my-package-data");
  await api.registerRoutes(
    [
      {
        method: "GET",
        path: "/clips/:name",
        handler: (request, { params }) =>
          api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
      },
      {
        method: "POST",
        path: "/notes",
        bodyLimit: 1024 * 1024,
        handler: async (request) => {
          const note = await request.json();
          await api.files.write(`notes/${note.id}.json`, JSON.stringify(note));
          return Response.json({ ok: true });
        },
      },
    ],
    { prefix: "/api/my-package" },
  );
}
```

<a id="package-files"></a>

#### Pliki pakietu

`api.files` wymaga uprawnienia `storage`. Ścieżki są względne wobec folderu pakietu, a foldery oddziela w nich `/`.

| Metoda | Co robi |
| --- | --- |
| `read(path)` | Bajty pliku jako `Uint8Array` albo `null`, gdy pliku nie ma. |
| `readText(path)` | Plik jako tekst UTF-8 albo `null`. |
| `write(path, data)` | Zastępuje cały plik napisem lub `Uint8Array` w jednym kroku, więc czytelnik widzi starą albo nową zawartość. Tworzy foldery pliku. |
| `append(path, data)` | Dopisuje dane na końcu pliku i w razie potrzeby go tworzy. Inaczej niż przy `write` czytelnik może zobaczyć część dopisanych danych, więc używaj tej metody do logów. |
| `move(from, to)` | Zmienia nazwę pliku lub folderu wewnątrz folderu pakietu. |
| `remove(path)` | Usuwa plik albo cały folder. Zwraca `false`, gdy nie było czego usunąć. |
| `list(prefix)` | Każdy plik, którego ścieżka zaczyna się od `prefix` (bez tego argumentu każdy plik), posortowany według ścieżki, każdy z polami `path`, `kind`, `size` i `lastModified` (milisekundy, jak w `File.lastModified`). |
| `stat(path)` | Te same pola dla jednego pliku lub folderu albo `null`. |
| `serve(path, request, options)` | `Response`, która wysyła plik, z zakresami bajtów, odpowiedziami na `HEAD` i `304` albo z `404`, gdy pliku nie ma. `options.contentType` domyślnie ma wartość `application/octet-stream`, a `options.cacheControl` wartość `private, max-age=0`. Odpowiedź zabrania skryptów, więc zapisany plik otwarty samodzielnie nie może działać jako strona Engine. |

Metoda zgłasza błąd dla ścieżki, która jest bezwzględna, ma pustą część, `.` lub `..`, zawiera `\` lub `:` albo zaczyna się od `.marinara/` niezależnie od wielkości liter, gdzie Engine trzyma własne zapisy. Zgłasza błąd także dla ścieżki, która przechodzi przez link, a lista pomija linki. Kopie zapasowe obejmują `package-data`, a odinstalowanie pakietu zachowuje jego folder.

<a id="move-files-from-an-old-folder"></a>

#### Przenoszenie plików ze starego folderu

`api.files.adoptLegacyFolder(folder, { into })` jeden raz kopiuje do własnego folderu pakietu folder, w którym pakiet trzymał pliki przed 1.866. `folder` jest względny wobec folderu danych, na przykład `long-term-memory`. `into` to folder wewnątrz folderu pakietu; bez tego argumentu jego najwyższy poziom.

1. Wpisz folder do `legacyDataFolders` w manifeście (najwyżej 8 wpisów, nazwy połączone znakiem `/`). Manifest, który zawiera choć jeden wpis, deklaruje capability API 1.866.
2. Wywołaj `adoptLegacyFolder` w `activate()`, zanim pakiet odczyta lub zapisze swoje pliki, i przełącz odczyty i zapisy pakietu na `api.files`.

Wywołanie zwraca `{ status, files, bytes, skipped }`:

- `copied` oznacza, że silnik zakończył kopiowanie. Dla każdej kopii zachował datę pliku i porównał rozmiar oraz SHA-256 z oryginałem. Wartości `files` i `bytes` dotyczą tylko skopiowanych plików.
- `nothing-to-copy` oznacza, że stary folder nie istnieje.
- `already-done` oznacza, że poprzednie wywołanie zakończyło się pomyślnie. Silnik zapisuje wynik w folderze pakietu.

Przed usunięciem starych plików sprawdź `skipped`. Lista zawiera pominięte ścieżki, w tym dowiązania. Silnik pozostawia stary folder bez zmian.

Zwykle folder `into` musi być pusty poza danymi silnika. Jeśli zaimportujesz profil z instalacji, w której pakiet już skopiował swój folder, następne wywołanie doda brakujące pliki lokalne. Pominie pliki, które już istnieją w miejscu docelowym, oraz niezmienione kopie pozostawione przez poprzednią instalację. Obie grupy trafią do `skipped`, nawet jeśli nie udało się dodać ani jednego pliku. Kolejne wywołanie zwróci tę samą listę.

Jeśli odczyt lub weryfikacja się nie powiedzie, wywołanie zgłosi błąd. Usuń przyczynę i spróbuj ponownie. Silnik zachowa przywrócone pliki i ponowi próbę skopiowania brakujących. Odrzuci ścieżki, których nie obsługuje `api.files`, na przykład nazwy zawierające `\` lub `:` albo folder `.marinara` w katalogu głównym pakietu. Aby uniknąć tego ostatniego konfliktu, wskaż podfolder w `into`.

Pakiet może przejąć folder tylko wtedy, gdy spełnione są wszystkie te warunki:

- Jego manifest wymienia folder w `legacyDataFolders`.
- Folder nie jest folderem danych Engine, nie leży w nim ani go nie zawiera, chyba że Engine odnotowuje, że właśnie ten pakiet trzymał tam pliki: `long-term-memory` dla Long-Term Memory, `conversation-call-character-videos` dla Conversation Calls, `gallery/quartermaster` dla Quartermaster i `gallery/slurp2-media` dla Slurp. Pakiet może też przejąć folder leżący wewnątrz tego, którego używał.
- W `capability-package-data` folder jest własnym folderem pakietu, `capability-package-data/<package id>`.
- Żaden inny zainstalowany pakiet nie wymienia tego folderu, folderu w nim ani folderu, który go zawiera.

Te sprawdzenia pomijają wielkość liter, tak jak Windows i macOS, więc `Gallery/quartermaster` liczy się jako `gallery/quartermaster`.

Serwery pakietów działają jako zaufany kod, więc ta reguła wyłapuje pomyłki. Nie jest piaskownicą.

<a id="web-routes"></a>

#### Trasy webowe

`api.registerRoutes(routes, { prefix })` wymaga uprawnienia `routes` i prefiksu `/api/<package id>` albo ścieżki pod nim. Rejestruje trasy tym samym kodem co `registerPrivilegedRoutes`, więc dostają te same sprawdzenia logowania i sekretu administratora, to samo sprawdzenie CSRF, te same limity treści żądania, te same odpowiedzi o błędach, te same wywołania `runInternalRoute` i te same zasady ponownego uruchamiania. Od wersji 1.869 trasa multimediów dostaje zamiast tego dostęp własnych plików multimedialnych Engine (zobacz [Capability API 1.869](#capability-api-1869-media-routes)). Zwraca obietnicę funkcji sprzątającej, którą Engine wywołuje także wtedy, gdy pakiet się zatrzymuje. Każda trasa jest obiektem:

| Pole | Znaczenie |
| --- | --- |
| `method` | `GET`, `POST`, `PUT`, `PATCH` lub `DELETE`. Trasa `GET` odpowiada też na `HEAD`. |
| `path` | Ścieżka pod prefiksem, z parametrami `:name`. |
| `bodyLimit` | Największa treść żądania w bajtach. Bez tego pola obowiązuje limit Engine. |
| `handler(request, { params })` | Dostaje `Request` i parametry ścieżki, a zwraca `Response` albo obietnicę takiej odpowiedzi. `signal` żądania przerywa się, gdy klient odejdzie przed wysłaniem odpowiedzi. |

Treść żądania musi być taka, jaką Engine przyjmuje na własnych trasach: JSON (przekazywany dalej jako tekst JSON, więc działają `request.json()` i `request.text()`), zwykły tekst albo dane formularza multipart (`request.formData()`), które napływają strumieniem i podlegają limitowi treści. Przed wersją 1.868 inne typy treści dostają odpowiedź `415` od Engine, zanim handler się uruchomi (zobacz [Capability API 1.868](#capability-api-1868-fastify-routes-on-web-routes)). Odpowiedź JSON jest kompresowana tak jak własne odpowiedzi Engine. Każda inna treść jest strumieniowana, więc duży plik można wysłać z `ReadableStream`. Handler, który zgłosi błąd, dostaje odpowiedź o błędzie od Engine.

<a id="capability-api-1867-engine-pictures-and-private-files"></a>

### Capability API 1.867: obrazy Engine i pliki prywatne

Niektóre pakiety czytają obrazy przechowywane przez Engine (awatary, obrazy z galerii i sprite'y Professor Mari), zapisują obraz w folderze awatarów czatu, aby uczynić go awatarem persony albo trzymają kopie zapasowe, które powinno móc odczytać tylko konto użytkownika. Przed wersją 1.867 potrzebowały do tego `node:fs` i ścieżki folderu (`context.dataDir` albo folderu samej aplikacji). Zastępują je dwa dodatki:

- `api.media`: obrazy Engine według adresu URL, pod którym Engine je udostępnia, tylko do odczytu, oraz obrazy, które pakiet zapisuje w folderze awatarów czatu.
- `api.files.write` i `api.files.append` przyjmują `{ private: true }` dla pliku, który może odczytać tylko jego właściciel.

Żaden z tych dodatków nie wymaga deklaracji wersji, aby z niego korzystać. Sprawdź `api.media`, zanim z niego skorzystasz, a wersję 1.867 deklaruj tylko wtedy, gdy pakiet bez niego nie działa. Żaden z dodatków nie wymaga nowego uprawnienia.

```js
export async function activate({ api }) {
  // Professor Mari's profile picture, which ships with the app.
  const mari = await api.media.read("/sprites/mari/Mari_profile.png");
  // A character's avatar, by the URL its card holds, when it is small enough to send.
  const info = await api.media.stat(character.avatarPath);
  const avatar = info && info.size <= 8 * 1024 * 1024 ? await api.media.read(character.avatarPath) : null;
  // An outfit picture, kept in this chat's avatar folder, as the persona's avatar in every chat.
  const avatarPath = await api.media.saveChatAvatar(chatId, portraitBytes);
  await api.runtime.resources.updatePersona(personaId, { avatarPath });
  // A checkpoint only the user's account can read.
  await api.files.write("checkpoints/latest.json", JSON.stringify(checkpoint), { private: true });
}
```

<a id="read-the-engines-pictures"></a>

#### Odczyt obrazów Engine

`api.media.read(url)` przyjmuje adres URL, który karta, czat albo post już zawiera, i zwraca `{ bytes, mimeType, size, lastModified }` albo `null`, gdy pod tym adresem nie ma obrazu. `bytes` to `Uint8Array`, `mimeType` to typ, na który wskazują bajty, a `lastModified` jest podane w milisekundach, tak jak `File.lastModified`. `api.media.stat(url)` zwraca to samo bez `bytes`, żeby pakiet mógł sprawdzić rozmiar przed odczytem. Parametry zapytania, takie jak `?v=2`, są pomijane.

| URL | Obraz | Uprawnienie |
| --- | --- | --- |
| `/api/avatars/file/<name>` | Awatar postaci albo persony | Brak |
| `/api/avatars/npc/<chat id>/<name>` | Awatar czatu: portret kogoś z tego czatu albo obraz zapisany przez `saveChatAvatar` | `chat-read` |
| `/api/gallery/file/<chat id>/<name>` | Obraz z galerii czatu | `chat-read` |
| `/api/characters/<id>/gallery/file/<name>` | Obraz z galerii postaci | Brak |
| `/api/characters/personas/<id>/gallery/file/<name>` | Obraz z galerii persony | Brak |
| `/api/global-gallery/file/<name>` | Obraz z Global gallery | Brak |
| `/sprites/<path>` | Sprite dołączony do aplikacji, na przykład `/sprites/mari/Mari_profile.png` | Brak |

Wywołania wykonują te same kontrole co własne trasy plików Engine. Po rozwinięciu dowiązań plik musi leżeć w folderze danych (w przypadku dołączonego sprite'a w folderze aplikacji), a jego bajty muszą być obrazem PNG, JPEG, WebP, GIF lub AVIF zgodnym z rozszerzeniem. Obraz z galerii jest odczytywany z folderu właściciela albo ze wspólnego folderu galerii, nawet gdy galeria nie ma dla niego wpisu. Każdy inny adres URL, na przykład pełny adres `https://`, zwraca `null`. Bez `chat-read` odczyt obrazu czatu zgłasza błąd, tak samo jak odczyt jego wiadomości. Obrazy karty i Global gallery nie wymagają żadnego uprawnienia, podobnie jak `api.runtime.resources` i `api.runtime.sprites`.

<a id="save-a-picture-as-a-chats-avatar"></a>

#### Zapis obrazu jako awatara czatu

`api.media.saveChatAvatar(chatId, bytes)` zapisuje obraz pod nową nazwą w folderze awatarów czatu, `DATA_DIR/avatars/npc/<chat id>`, i zwraca jego adres URL, na przykład `/api/avatars/npc/<chat id>/<package id>_<32 hex digits>.png`. Przekaż ten adres jako `avatarPath` do `api.runtime.resources.updatePersona`, aby obraz stał się awatarem persony. To zmienia samą personę, więc nowy awatar pojawia się w każdym czacie, a nie tylko w tym, w którego folderze leży plik. Obraz musi być w formacie PNG, JPEG, WebP, GIF lub AVIF, a jego rozszerzenie wynika z bajtów. Wywołanie zgłasza błąd dla identyfikatora czatu zawierającego `/`, `\` lub `..`.

Engine przechowuje te obrazy, dopóki pakiet ich nie usunie. `api.media.removeChatAvatar(url)` usuwa obraz zapisany przez pakiet i zwraca `false`, gdy już go nie ma. Dla każdego innego obrazu wywołanie zgłasza błąd, więc pakiet nie może usunąć portretów Engine ani obrazów innego pakietu. Oba wywołania wymagają uprawnienia `storage`, podobnie jak `api.runtime.integrations.images.save`.

<a id="private-files"></a>

#### Pliki prywatne

`api.files.write(path, data, { private: true })` i `api.files.append(path, data, { private: true })` zostawiają plik, który może odczytać i zapisać tylko konto, na którym działa Marinara (tryb `0600`). Służą do kopii zapasowych i punktów kontrolnych. `append` czyni prywatnym także plik, który już istniał. W systemie Windows, który nie ma takich trybów, plik dostaje te same prawa dostępu co reszta folderu danych.

<a id="capability-api-1868-fastify-routes-on-web-routes"></a>

### Capability API 1.868: trasy Fastify jako trasy webowe

Trasy dodawane starszym sposobem, przez `registerPrivilegedRoutes`, czytają treść i query przetworzone przez Fastify, zwracają obiekty, które Fastify wysyła jako JSON, i mogą dodawać parser typu treści dla treści takiej jak kopia zapasowa `.zip`. Od wersji 1.868 `api.registerRoutes` też robi to wszystko, a tabela pod listą pokazuje, co zastępuje resztę trasy Fastify:

- Drugi argument handlera zawiera też `query` i `body`. `query` to query string, z tablicą dla nazwy podanej więcej niż raz, tak jak w `request.query` w Fastify. `body` to przetworzona treść JSON albo tekst treści `text/plain`, tak jak w `request.body` w Fastify, oraz `undefined` dla każdej innej treści. `Request` nadal niesie treść.
- Handler może zwrócić dowolną wartość zamiast `Response`. Engine wysyła ją jako JSON ze statusem 200, a `undefined` jako pustą odpowiedź 200. Aby ustawić inny status albo nagłówki, zwróć `Response`.
- Treść typu, dla którego Engine nie ma parsera, na przykład `application/zip` albo `application/octet-stream`, trafia do handlera nieprzeczytana, zamiast dostać odpowiedź `415`. Przeczytaj ją przez `request.arrayBuffer()` albo czytaj strumieniowo z `request.body`. Obowiązuje ją `bodyLimit` trasy: czytanie ponad limit kończy się błędem `413`, który Engine wysyła, gdy handler go nie przechwyci. Trasy dodane starszym sposobem zachowują dla takiej treści odpowiedź `415`.

Pakiet nie może korzystać z tych funkcji bez sprawdzenia wersji. Wersje Engine starsze niż 1.868 nie przekazują `query` ani `body`, kończą błędem handler, który zwraca coś innego niż `Response`, i odrzucają inne typy treści, więc pakiet, który na tym polega, deklaruje 1.868 albo sprawdza `api.runtime.capabilityApi`.

| Trasa Fastify | Trasa dla `api.registerRoutes` |
| --- | --- |
| `request.body`, `request.query`, `request.params` | `body`, `query` i `params` w drugim argumencie |
| `request.headers["x-name"]` | `request.headers.get("x-name")` |
| Zwrócenie obiektu | Zwrócenie go tak samo |
| `reply.code(404).send(body)` | `return Response.json(body, { status: 404 })` |
| `reply.header(name, value)` | `headers` odpowiedzi `Response`, którą zwraca handler |
| `{ bodyLimit }` w opcjach trasy | `bodyLimit` w trasie |
| `addContentTypeParser` dla treści trasy | Nic: przeczytaj treść z `Request` |

```js
await api.registerRoutes(
  [
    {
      method: "POST",
      path: "/battle",
      handler: (_request, { body, query }) => startBattle(body.runId, query.timeZone),
    },
    {
      method: "POST",
      path: "/restore",
      bodyLimit: 512 * 1024 * 1024,
      handler: async (request) => {
        const archive = new Uint8Array(await request.arrayBuffer());
        if (archive.length === 0) return Response.json({ error: "Upload a backup archive." }, { status: 400 });
        return Response.json(await startRestore(archive), { status: 202 });
      },
    },
  ],
  { prefix: "/api/my-package" },
);
```

<a id="capability-api-1869-media-routes"></a>

### Capability API 1.869: trasy multimediów

Trasa z `api.registerRoutes` wymaga przeglądarki, w której zalogowano się w aplikacji Marinara Engine, tego komputera albo sekretu administratora. Strona wysyła sekret administratora ze swoimi wywołaniami API, ale `<video>`, `<audio>`, `new Audio()` i `<img>` nie wysyłają ani sekretu, ani nagłówka CSRF, którego potrzebuje zapamiętany dostęp administratora. Na urządzeniu, na którym wpisano tylko sekret administratora, albo w zaufanej sieci bez logowania plik wysyłany przez taką trasę dostaje odpowiedź `403`, a własne awatary, obrazy z galerii i filmy Engine się tam wczytują.

Ustaw `media: true` na trasie `GET`, która wysyła taki plik. Trasa dostaje wtedy dostęp, jaki mają własne trasy plików multimedialnych Engine, na przykład `/api/avatars/file/<name>`: każde urządzenie, które może otworzyć aplikację, może ją wczytać, a urządzenie, które nie może otworzyć aplikacji, jest odrzucane jak dotąd. Żądania `HEAD` do tej trasy dostają ten sam dostęp.

```js
await api.registerRoutes(
  [
    {
      method: "GET",
      path: "/clips/:name",
      media: true,
      handler: (request, { params }) => api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
    },
  ],
  { prefix: "/api/my-package" },
);
```

- Używaj tego tylko na trasie, która wysyła plik wczytywany przez stronę. Trasa nie może niczego zmieniać, bo każda strona otwarta na urządzeniu może ją wczytać.
- `media: true` na trasie z inną metodą sprawia, że `registerRoutes` zgłasza błąd.
- Ścieżka, którą pakiet w tym samym uruchomieniu Engine zarejestrował najpierw przez `registerPrivilegedRoutes`, zachowuje sprawdzenie administratora do ponownego uruchomienia Engine, bo Fastify zachowuje hooki pierwszej rejestracji trasy.
- Pakiet nie musi deklarować wersji 1.869. Wersje Engine starsze niż 1.869 ignorują `media` i zostawiają sprawdzenie administratora, więc plik wczytuje się tylko tam, gdzie działają pozostałe trasy pakietu.

<a id="capability-api-1885--agent-content-packs"></a>
### Capability API 1.885 – Pakiety zawartości dla agentów

W manifeście v2 oficjalnego archiwum ZIP agenta możesz zadeklarować `contributions.contentPacks`. Każdy wpis zawiera `id`, `name`, `required`, `bytes` (łącznie indeks i pliki) oraz `sha256` (indeks). W zwykłych agentach pomiń to pole. Jeśli agent korzysta z pakietów, ustaw `capabilityApi` na `{"major":1,"minor":885}` lub nowszą wersję z serii 1.x. Jeśli silnik nie rozpoznaje `contributions.contentPacks`, pomija cały wpis agenta w katalogu.

Identyfikator pakietu musi mieć od 1 do 48 znaków. Grupy małych liter ASCII i cyfr oddzielaj pojedynczym łącznikiem (`city-art-2`). Nadaj pakietowi niepustą nazwę w jednym wierszu, liczącą najwyżej 100 znaków. Skróty SHA-256 zapisuj jako 64 cyfry szesnastkowe, używając małych liter.

Opublikuj `artifacts/content-packs/<agent>/<sha256>/index.json` wraz z plikami w odpowiedniej gałęzi Marinara-Agents. W indeksie lista `files` podaje dla każdego pliku ścieżkę względną `path`, rozmiar `bytes` i `sha256`.

Ścieżka może mieć do 160 znaków wraz z rozszerzeniem. W nazwach folderów i nazwach plików bez rozszerzenia używaj tylko liter ASCII, cyfr oraz znaków `_` i `-`. Nazwy folderów oddzielaj znakiem `/`. Przed rozszerzeniem wstaw jedną kropkę, a rozszerzenie zapisz małymi literami (`.json`, `.png`, `.jpg`, `.jpeg`, `.gif` lub `.webp`).

W katalogu głównym nazwa `index.json` jest zarezerwowana dla indeksu pakietu. Inne pliki w tym katalogu nazwij inaczej. W podfolderach możesz użyć ścieżki takiej jak `cards/index.json`. Wymień co najmniej jeden plik i dla każdego podaj dodatnią liczbę bajtów. Każdy plik `.json` musi zawierać poprawny JSON. Rozszerzenie musi odpowiadać formatowi obrazu. Dla JPEG możesz użyć zarówno `.jpg`, jak i `.jpeg`.

Agent może zadeklarować do 32 pakietów o łącznym rozmiarze do 1 GiB. Każdy pakiet może zawierać do 1024 plików po maksymalnie 16 MiB. Indeks nie może przekraczać 512 KiB, a cały pakiet razem z indeksem 256 MiB. Używaj różnych identyfikatorów pakietów i skrótów indeksów. Ścieżki plików muszą być unikatowe nawet po pominięciu wielkości liter.

Odczytuj zainstalowane pliki przez `GET /api/capability-packages/:id/content-packs/:packId/assets/*`. Niewybrany pakiet zwraca `404`. Aby zaktualizować pakiet, opublikuj nową wersję agenta. Użytkownik sprawdza razem pakiety wymagane i wybrane wcześniej pakiety opcjonalne.

<a id="capability-api-1882-a-rulesets-choose-your-action-fights"></a>
### Capability API 1.883: tabele pakietów w stałej liczbie plików

`context.app.db._fileStore.registerTables(tables, { groupRows: true })` trzyma wiersze każdej wymienionej tabeli w 32 plikach zamiast w jednym pliku na wiersz, co przy dużej tabeli otwiera się znacznie szybciej. Starsza wersja Engine ignoruje drugi argument i zachowuje jeden plik na wiersz, więc pakiet nie musi deklarować wersji. Pakiet, który używa `groupRows`, musi zawsze czekać na `registerTables` przez `await`, ponieważ wywołanie zwraca obietnicę (promise) także na komputerze. Aplikacja Engine czyta wtedy wiersze krótkimi porcjami i w tym czasie nadal odpowiada na żądania.

Aplikacja Engine konwertuje istniejącą tabelę w tle, gdy rejestruje ją z tą opcją, i zachowuje archiwum starych wierszy. Pakiet zaktualizowany podczas działania aplikacji Engine zostaje skonwertowany przy następnym jej uruchomieniu. Skonwertowana tabela pozostaje skonwertowana, gdy późniejsza wersja pakietu pomija opcję. Wersja Engine starsza niż format pamięci 14 odmawia uruchomienia na skonwertowanych danych. Zobacz `docs/development/file-storage.md`.

### Capability API 1.882: walki Choose Your Action w zestawie zasad

Definicja zestawu zasad może zawierać `cya`: opis walki w Choose Your Action, stylu turowym bez planszy. Ktoś wybiera akcję, jej cel może odpowiedzieć, następuje rzut według własnych zasad zestawu, a plik określa jego skutki. Zestaw zasad z `cya` bez `combat` korzysta z tego stylu; obok `combat` jest to kolejny styl do wyboru. Wymagane są tylko `actions`, `health` i `foes`, a żaden element nie jest przypisany do jednego systemu.

- `order`, `turn`: kto działa kiedy (najpierw drużyna albo według wartości z arkusza) i ile akcji głównych oraz dodatkowych przypada na turę.
- `actions`: dostępne działania, każde z testem `check`, dozwolonymi odpowiedziami `answers`, kosztem `cost`, dodatkami `extras` oraz skutkami zwycięstwa, remisu i porażki. `answers` to możliwe reakcje celu (unik, kontratak, skok za osłonę).
- `compare`: sposób porównywania dwóch rzutów: według przedziałów wyników `bands` albo sum `totals`.
- `health`: obrażenia odejmowane z puli `pool` (z pancerzem, poważnymi ranami i umieraniem), zaznaczane na polach `boxes` z konsekwencjami albo zagrożenie wymagające określonej liczby kroków `steps`.
- `weapons`, `range`, `crowded`, `best`: znaczenie listy broni w arkuszu, wpływ odległości na trudność strzału i przedziały wyników zadające największe obrażenia.
- `spends`, `invoke`, `pool`, `concede`: koszty ponoszone po rzucie kośćmi przez drużynę i jej wrogów.
- `dread`: koszt zobaczenia stworzenia i moment załamania. `breaks` oznacza utratę określonej ilości naraz, a `limits` określa skutki wzrostu licznika do części innego licznika lub spadku do danej wartości. Oba obowiązują także przy teście tego rzutu obronnego poza walką, gdy epizod jest opisywany mistrzowi gry.
- `zones`, `chase`, `places`, `conditions`, `ends`: pozycje postaci, sposób ucieczki, korzyści z miejsca, wpływ stanu na rzut oraz znaczenie pełnego lub pustego licznika.
- `foes`: poziomy `grades` dla osób i rzeczy wymyślanych w fabule oraz stworzenia `creatures` z zagrożeniem `threat` względem jednego członka drużyny.

Wartość z arkusza zapisuje się jako `{ "skill": "dodge" }` (także `save`, `ability`, `derived`, `field`, `track`, `pool`); wróg odczytuje ten sam identyfikator z własnego `numbers`, gdzie `any` zastępuje każdą niewymienioną umiejętność i rzut obronny. Obrażenia zapisuje się jako sumę kości, liczb i słów, np. `1d10+db` lub `margin`, a znaczenie słów określa się w `amounts`.

Postać może walczyć bronią ze swojego arkusza i każdą bronią z toreb, której nazwę zna `weapons.known`.

Broń może wskazywać amunicję `ammo`, którą jest ładowana i która pochodzi z toreb. Na początku walki zawiera tyle amunicji, ile drużyna ma do tej broni, nie więcej niż `shots`, więc broń, do której nikt nie ma nabojów, jest pusta. `weapons.take` to akcja podniesienia broni poległego sojusznika, a `weapons.crossfire` utrudnia strzał do kogoś, z kim sojusznik walczy wręcz.

Instalacja odrzuca definicję z `cya`, jeśli deklarowana wersja jest starsza niż 1.882.

### Capability API 1.880: testy, które zmieniają arkusz

Trzy opcjonalne części zestawu zasad dla systemów, w których rzut kośćmi coś kosztuje:

- `resolution.marks`: co rzut sam zapisuje w arkuszu rzucającej postaci. Każdy wpis ma `on` (`always`, `success`, `failure`, `critical-success`, `critical-failure`, `complication`, `dark-highest`, `exact`), może ograniczać się do wybranych przedziałów wyników (`bands`) albo do niektórych `skills`, `saves` lub `abilities` i podnosi (`up`) lub obniża (`down`) wartość jednego toru (`track`) albo jednej puli (`pool`) o `amount`: liczbę, wynik rzutu kośćmi, liczbę pomniejszoną o najwyższą kość (`{ "lessHighest": 6 }`) albo `"stakes"`, czyli to, co Game Master zapisuje w teście jako `stakes="1/1d6"` (najpierw wartość przy sukcesie, potem przy porażce).
- `resolution.buys`: za co gracz może zapłacić z toru lub puli. `dice` kupuje się przed rzutem, przy rodzajach rozstrzygania, które rzucają pulą kości. `bonus` dodaje się do nieudanego rzutu tyle razy, ile potrzeba do sukcesu, najwyżej `most` razy, i nic nie kosztuje, jeśli nawet z nim rzut nie mógłby się udać. `reroll` powtarza rzut w nieudanym teście. Game Master zapisuje w teście `buy="id"`.
- `atMax` i `atMin` zwykłego toru: inne tory, które przesuwa, stan bieżący, który ustawia, wartość, do której wraca (`resets`), i tekst dla Game Master.

Zapis zawiera wtedy `bought="…"` i `marked="…"`, a Game Master nie pisze komendy arkusza dla żadnego z nich. Instalacja odrzuca definicję z którąkolwiek z tych części przy deklaracji starszej niż 1.880.

### Capability API 1.879: wolne ręce, chwyty kończące się wraz z oddaleniem i dolna granica budżetu

- Test przeciwstawny w `combat.contests` może wymagać wolnego miejsca na przedmiot (`freeSlot`). Bez wolnego miejsca test nie jest dostępny.
- Stan nałożony przez test przeciwstawny może się kończyć, gdy odległość jego posiadacza od zwycięzcy przekroczy określoną wartość (`onWin.applies[].endsAway`).
- Budżet spotkania może określać `combat.threat.budget.floor`, czyli minimalną część budżetu, którą powinna osiągać wartość walki. Poziom wymyślonych przeciwników jest podnoszony po jednym, aż ta wartość zostanie osiągnięta.
- Te klucze wymagają wskazanej wersji. Aplikacja w wersji starszej niż 1.879 odrzuca zestaw zasad, który je zawiera, więc zestaw korzystający z choćby jednego z nich deklaruje 1.879. Bez uprawnień.

### Capability API 1.877: plik serwera dla telefonów

Aplikacja na telefon (#11270) uruchamia Engine w swoim widoku sieciowym, bez Node. Nie może tam wczytać pliku `server.mjs` pakietu: widok sieciowy nie ma `node_modules`, a kod, który używa własnego `await` widoku sieciowego, traci blokady czatów i transakcje magazynu, które śledzi Engine. Dlatego pakiet zawiera drugą kompilację tego samego serwera, dla telefonów, i wskazuje ją w `entrypoints.phoneServer`:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 877 },
  "entrypoints": { "server": "server.mjs", "phoneServer": "phone-server.js" }
}
```

- Plik dla telefonów jest wymieniony w `files` z rozmiarem i SHA-256, jak każdy inny plik, i wymaga obok siebie `entrypoints.server`.
- Engine działający na Node, na komputerze albo w Termux, sprawdza ten plik i nigdy go nie wczytuje. Aplikacja na telefon też sprawdza każdy plik i uruchamia plik dla telefonów zamiast `server`.
- W aplikacji na telefon pakiet, który ma `server` i nie ma `phoneServer`, zostaje zainstalowany i wyłączony. Jego dane i wersja są zachowane.
- Ten klucz wymaga deklaracji wersji. Wersje Engine starsze niż 1.877 odrzucają manifest z tym kluczem, więc pakiet, który go ma, deklaruje 1.877.

#### Kompilacja pliku dla telefonów

Skompiluj go narzędziem Engine z kopii repozytorium Engine z zainstalowanymi pakietami (`pnpm install`). Jako polecenie:

```bash
node scripts/build-package-phone-server.mjs path/to/server.mjs --out path/to/phone-server.js
```

Albo ze skryptu kompilacji pakietu, gdzie każda opcja oprócz `entry` trafia do esbuild:

```js
const { buildPackagePhoneServer } = await import(`${engineRoot}/scripts/build-package-phone-server.mjs`);
const { text } = await buildPackagePhoneServer({ entry: "src/server.ts" });
```

Narzędzie dołącza do pliku to, co importuje serwer, na przykład `zod`. Kończy się błędem, gdy znajdzie coś, czego telefon nie może uruchomić, i wymienia każdy taki przypadek z plikiem, w którym to jest:

- moduł Node, którego wersji telefon nie ma, na przykład `node:net`, albo funkcja, której brakuje w jego wersji, na przykład `cpus` z `node:os`;
- pakiet, który potrzebuje samego Node, na przykład `sharp`;
- `import()` albo `require()` czegoś, czego kompilacja nie widzi;
- `await` poza funkcją.

Nie sprawdza funkcji odczytanej z tego, co zwraca `require()`, ani nazwy, którą ma tylko plik CommonJS, na przykład `__dirname`. Jedno i drugie kończy się błędem, gdy pakiet działa.

#### Czego serwer może używać na telefonie

- `activate(context)` dostaje to samo `api` co na komputerze. `context.app` to własny router Engine, który przyjmuje wywołania Fastify używane przez Engine i nie jest samym Fastify. `context.dataDir` to ścieżka w pamięci aplikacji.
- `async_hooks`, `crypto`, `fs`, `fs/promises`, `os`, `path`, `stream`, `stream/promises`, `string_decoder`, `url`, `util` i `zlib` zawierają funkcje, których Engine używa na telefonie, i kilka takich, które wywołują tylko pakiety. `AsyncLocalStorage` ma `run`, `exit` i `getStore`, `AsyncResource` ma `runInAsyncScope` i `bind`, a `zlib` ma `deflateSync` i `inflateSync`.
- `homedir()` z `node:os` zwraca `/`. Ten folder nie zawiera żadnego pliku aplikacji i żadnego nie przyjmuje: odczyt kończy się tam błędem `ENOENT`, jak w przypadku pliku, którego nie ma na komputerze, a zapis błędem `EROFS`.
- `import.meta.url` podaje adres `server` wśród zainstalowanych plików, więc ścieżka zbudowana na jego podstawie znajduje pliki obok serwera.
- To, co serwer trzyma dla jednego wywołania, na przykład blokada czatu albo wartość `AsyncLocalStorage`, przetrwa `await`, obietnice i timery. Nie dostaje tego funkcja, którą wywołuje sam widok sieciowy, na przykład `pull` obiektu `ReadableStream` albo nasłuchiwanie zdarzeń. Nie czekaj tam na pracę nad czatem, który zablokowało to samo wywołanie: obie strony czekałyby na siebie nawzajem.
- Czytaj pliki przez `node:fs/promises` albo `api.files`. `readFileSync` zgłasza błąd, bo telefon czyta swoją pamięć tylko asynchronicznie.
- `fetch` łączy się z własnym API Engine tak jak na komputerze, pod adresem `http://127.0.0.1` lub `http://localhost` z portem z `process.env.PORT` albo 7860, gdy nie jest ustawiony. Aplikacja sama odpowiada na żądanie i sprawdza je tak jak komputer, więc wysyłaj te same nagłówki. Nie bierz portu z żądania, które otrzymują twoje trasy: na telefonie to nie jest port, na którym odpowiada Engine.
- Engine odpowiada pod własnym adresem dopiero po uruchomieniu. Żądanie wysłane w `activate` podczas uruchamiania Engine kończy się tam błędem.
- Z każdym innym adresem `fetch` łączy się przez aplikację.
- Poczekaj na zakończenie `context.app.db._fileStore.registerTables(tables)`. Na telefonie wywołanie zwraca obietnicę (promise) i najpierw czyta pliki tabel, więc zapytanie do jednej z tych tabel kończy się błędem, dopóki obietnica się nie spełni. Na komputerze rejestruje je, zanim się zakończy, chyba że pakiet przekazuje `groupRows` (zobacz Capability API 1.883).
- `api.files.adoptLegacyFolder` kopiuje stary folder, który przyszedł z profilem lub kopią zapasową z komputera. Każda kopia ma czas swojego utworzenia, a nie datę oryginału, bo pamięć telefonu sama ustawia czas plików.

<a id="compatibility-migration"></a>

## Migracja zgodności

Przy pierwszym uruchomieniu po aktualizacji:

- własni agenci pozostają nietknięci;
- każdy dawny wbudowany agent widoczny w tej instalacji zostaje zapisany jako zainstalowany;
- mapy, rozmowy w trybie Conversation i gry w trybie Conversation zachowują dotychczasową dostępność;
- dotychczasowa konfiguracja poszczególnych czatów, migawki, stan gry, historia rozmów i pamięć agentów zostają na miejscu;
- migracja jest idempotentna i zapisuje swoje zakończenie dopiero wtedy, gdy wszystkie wpisy o dawnej dostępności są trwałe.

Artefakty dawnych pakietów nadal są dostępne w oficjalnym katalogu jako źródła migracji. Świeża instalacja ich nie pokazuje ani nie aktywuje, dopóki nie zostaną zainstalowane ręcznie.

## Odinstalowanie

Odinstalowanie usuwa pakiet z wyborów w aktywnych czatach, kasuje jego konfigurację agenta oraz pobrane pliki wykonywalne, a w razie potrzeby odłącza jego środowisko uruchomieniowe przy restarcie. Historyczne czaty, wiadomości, migawki map, podsumowania rozmów i zakończone rozgrywki nadal da się odczytać, więc usunięcie pakietu nie zniszczy niczyjej pracy. Trwałe usunięcie historycznych danych domenowych to osobna, jawna decyzja użytkownika.

Każde odinstalowanie wymaga potwierdzenia. Objęte nim czaty wracają do zwykłych powierzchni podstawowych bez uszkodzenia historii.

## Interfejs katalogu

Panel **Agents** (Agenci) zawiera przycisk `Agent organizer`, odpowiadający przyciskowi `Download` w panelach Characters i Personas, który otwiera Card browser. Przycisk agentów otwiera pełnoekranową, responsywną bibliotekę z wyszukiwaniem, rodzajami pakietów, informacją o zgodności, stanem instalacji i aktualizacji, uprawnieniami, kosztem miejsca na dysku, dokumentacją oraz przyciskami odinstalowania.

Na komputerze obok stron katalogu widać pasek boczny z wyszukiwaniem, filtrem trybu i sekcjami. Na telefonie wyszukiwanie, filtr trybu i kafelki sekcji znajdują się nad stroną; strona agenta zastępuje listę, z jawną nawigacją wstecz i akcjami wygodnymi pod palec. Stany pusty, offline, niezgodny, uszkodzone pobieranie, przerwana instalacja, aktualizacja, wycofanie i wymagany restart są obsłużone pełnoprawnie.

## Warunek zakończenia wydzielenia

Wydzielenie jest kompletne dopiero wtedy, gdy podstawowe produkcyjne paczki klienta i serwera nie zawierają już implementacji pakietu, świeża instalacja nie potrafi jej aktywować bez pobrania pakietu, instalacja po aktualizacji ją zachowuje, a instalacja, aktualizacja i odinstalowanie pakietu przechodzą pomyślnie na komputerze, telefonie i systemach plików zgodnych z Termux.

### Capability API 1.30: tory ran, wydawanie zasobów na test i walki z torem ran

Wpis `live.tracks` zestawu może deklarować `levels` i `kinds`, zmieniając ograniczoną liczbę całkowitą w TOR RAN: kolumnę pól z własnymi etykietami i karami, na których zaznacza się bieżącą ranę postaci. `levels` to 1-16 poziomów od najlepszego do najgorszego, każdy z `label` i całkowitym `penalty`. `kinds` to 1-6 rodzajów obrażeń, każdy z `id`, krótkim `label` i odrębnym `severity`. `kinds` bez `levels` jest odrzucane, bo nie byłoby czego oznaczać. `resolution.penaltyFrom` wskazuje tor, którego kara dotyczy każdego rzutu: przy `dice-pool` odejmuje kości, nie poniżej `pool.min`, a przy `dice-sum` daje stały modyfikator.

Wersja 1.30 dodała też poniższe elementy; pakiet dostarczający choć JEDEN deklaruje 1.30:

- `combat.health` może wskazać tor ran zamiast puli. Wtedy `combat.damageKinds` określa znaczniki typów obrażeń: `default`, opcjonalne mapowanie `byType` i `marks`, gdzie `per-blow` zaznacza pole za trafienie, a `per-point` liczy poziomy zdrowia z obrażeń. `damageKinds` jest wymagane przy torze ran i odrzucane przy puli.
- `resolution.spend` (tylko `dice-pool`): pula, z której gracz może wydawać zasoby na test, koszt jednej płatności, czy kupuje `successes`, czy `dice`, oraz `perCheck`, limit na rzut.
- `mechanics.check` wpisu katalogu: wpływ WYBRANEJ przez postać rzeczy na test jako `reroll` (`upTo` i `once` lub `until`), `dice`, `successes` albo `threshold`. Też tylko pule.

```json
{
  "capabilityApi": { "major": 1, "minor": 30 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Długość toru ran wynika z poziomów, więc `min` wynosi 0, a `max` to `levels.length`. Inna deklaracja jest odrzucana, nie poprawiana po cichu. `resolution.penaltyFrom` musi wskazywać tor ran: zwykły licznik nie ma kary.

Deklaracja wersji jest wymagana z tego samego powodu co 1.20-1.28: Engine nieznający `levels`, `kinds`, `penaltyFrom`, `damageKinds`, `resolution.spend` lub `mechanics.check` odrzuca cały plik zasad. Instalacja czyta zweryfikowane bajty `ruleset.json` i odrzuca pakiet ze starszą deklaracją. Bez zmian dla zestawu ze zwykłymi licznikami, zdrowiem jako pulą i bez wydatków na test.

### Capability API 1.29: możliwości jednej tury walki zestawu

Pięć opcjonalnych dodatków do `combat` i wpisów katalogu używanych w walce:

- Jedno trafienie może zadać do trzech DODATKOWYCH porcji obrażeń poza pierwszą. `mechanics.plus` wpisu katalogu i `damage.plus` akcji stworzenia mają postać `{ dice?, flat?, type?, save?: { save,
difficulty?, onSuccess: "none" | "half" } }`: osobne rzuty i typy, osobne podwojenie przy krytyku oraz rzuty obronne celu, ale nadal jedna kontrola koncentracji i upadku dla całego trafienia.
- `combat.attacks[].strikes` to odwołanie do wartości określające liczbę uderzeń za jedno wydanie budżetu listy. Pozostałe są dostępne do końca tury; gdy jakiekolwiek pozostają, wszystkie wiersze tej listy nie zużywają budżetu.
- `mechanics.free` nie zużywa budżetu, `mechanics.gives` oddaje go tylko na tę turę z ograniczeniem do maksimum, a `mechanics.standard` kupuje nazwane standardowe akcje innym budżetem. Wpis `utility` z `gives` lub `standard` jest oferowany zamiast pomijany.
- Nowy rodzaj wpisu `rider` i własne `riders` stworzenia dodają obrażenia do pierwszego pasującego trafienia w turze lub rundzie. Działają automatycznie i nigdy nie pojawiają się w menu.
- Zamknięta lista efektów stanów zyskuje `own-saves-advantage`, `own-saves-disadvantage`, `resist-all`, `cannot-target-source` i `cannot-approach-source`. Stan może ograniczać rzuty obronne przez `saves`, działać tylko przy widocznym źródle (`whileSourceInSight`) albo kończyć się po jego upadku (`endsWhenSourceDown`).

```json
{
  "capabilityApi": { "major": 1, "minor": 29 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Deklaracja wersji jest wymagana z tego samego powodu co w 1.20-1.28: Engine nieznający tych kluczy odrzuca cały plik zasad lub katalogu. Instalacja czyta zweryfikowane bajty `ruleset.json` i każdego zadeklarowanego `catalogs/<id>.json`, odrzucając starszą deklarację dla obu. Bez nowych uprawnień i bez zmian, gdy zestaw nie deklaruje tych pól.

### Capability API 1.28: walka zestawu na planszy

Blok `combat` może określać wartość pola planszy we własnej jednostce odległości (`distance: { label, perCell }`), Bez tego klucza walka nie może korzystać z pozycji. Blok może też deklarować następujące klucze: `ranged` określa karę za strzał poza zwykły zasięg lub z wrogiem na sąsiednim polu; `cover` dodatek osłony do obrony; `opportunity` budżet ataku na odchodzącego przeciwnika. Lista ataków może mieć `reach` i `range` czytane z kolumny lub wspólne dla wierszy. `range` akcji stworzenia może być `{ "normal": 30, "long": 120 }` zamiast liczby.

```json
{
  "capabilityApi": { "major": 1, "minor": 28 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Deklarowanie `ranged`, `cover`, `opportunity` albo zasięgu broni BEZ `distance` jest odrzucane przy imporcie: nic nie znaczy bez pola do pomiaru. Plansza używa generatora, terenu i rozmieszczenia taktycznego stylu walki, więc nie dodaje drugiego modelu pola bitwy ani uprawnień.

Deklaracja wersji jest wymagana z tego samego powodu co w 1.20-1.27: Engine nieznający kluczy odrzuca cały plik zasad albo katalog ze stworzeniem o podwójnym zasięgu. Instalacja czyta zweryfikowane bajty `ruleset.json` i wszystkich zadeklarowanych `catalogs/<id>.json`, odrzucając starszą deklarację. Bez zmian dla zestawu bez odległości.

### Capability API 1.27: bestiariusze zestawu

Katalog zestawu zasad może deklarować `"holds": "creatures"` i zamiast wierszy arkusza zawierać bloki statystyk stworzeń. Stworzenie jest opisane liczbami, które blok `combat` już deklaruje: zdrowiem, które może być liczbą albo rzutem kośćmi na początku walki, obroną, modyfikatorem inicjatywy, wartościami cech i modyfikatorami rzutów obronnych według identyfikatorów arkusza, typami obrażeń, na które jest odporne, podatne albo niewrażliwe, stanami, którym nigdy nie podlega, poziomem zagrożenia, cechami pokazywanymi GM oraz akcjami, które mogą trafiać, wymuszać rzut obronny, nakładać stan, mieć limit użyć, odnawiać się rzutem, wykonywać sekwencję innych akcji bloku za jeden budżet albo kosztować własne punkty specjalne stworzenia.

```json
{
  "capabilityApi": { "major": 1, "minor": 27 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/beasts.json"] } }
}
```

Katalog stworzeń nie deklaruje `feeds` i nigdy nie pojawia się w selektorze edytora arkusza: czyta go walka, a nie arkusz postaci. Walka, która go czyta, to styl `ruleset` reżysera walki, który nie wymaga własnego poziomu Capability API: rozgrywa każdy blok `combat` i bestiariusz, które zainstalowany zestaw zasad już zawiera.

Deklaracja wersji jest wymagana z tego samego powodu co 1.20-1.26: Engine, który nie umie odczytać `holds` ani `creature` wpisu, odrzuca cały plik zasad albo plik katalogu, który je zawiera, więc instalacja czyta zweryfikowane bajty `ruleset.json` i każdego zadeklarowanego `catalogs/<id>.json` i odrzuca każdy z nich przy starszej deklaracji. Bez uprawnień i bez zmian dla zestawu bez bestiariusza.

<a id="capability-api-126-ruleset-combat"></a>

### Capability API 1.26: rodzimy format walki zestawu

Zestaw zasad może zawierać opcjonalny blok `combat` najwyższego poziomu, który określa, jak walka jest ROZSTRZYGANA przy użyciu liczb z zestawu zasad: co się rzuca i przeciw czemu, ekonomię akcji, które listy arkusza są atakami, a które zdolnościami, co robią jego stany, koncentrację, co dzieje się z postacią przy zerze, jakie typy obrażeń istnieją i z jakiej skali wybiera się przeciwnika. W tym samym wydaniu `mechanics` wpisu katalogu może określać, ile celów obejmuje, że zawsze trafia, jakie stany nakłada, jakie punkty tymczasowe daje, jak rośnie razem z arkuszem i jaki budżet zużywa.

```json
{
  "capabilityApi": { "major": 1, "minor": 26 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Gra na zestawie zasad, który deklaruje `combat`, przy włączonym reżyserze walki toczy bitwy według tego bloku na ekranie bitwy. Zestaw bez niego walczy tak jak wcześniej: przez blok `battle` albo według wybranego przez gracza stylu Classic lub Tactical.

Deklaracja wersji jest wymagana z tego samego powodu co 1.20-1.25: Engine, który nie umie odczytać `combat` ani nowych kluczy `mechanics`, odrzuca cały plik zasad albo plik katalogu, który je zawiera, więc instalacja czyta zweryfikowane bajty `ruleset.json` i każdego zadeklarowanego `catalogs/<id>.json` i odrzuca każdy z nich przy starszej deklaracji. Bez uprawnień i bez zmian dla zestawu bez obu tych elementów.

### Capability API 1.25: warstwy i wskazówki świata

Zestaw zasad może deklarować opcjonalną tablicę `layers` najwyższego poziomu: nazwane warianty samego siebie (Low magic, Hard winter), które gracz włącza przy tworzeniu gry i które zostają utrwalone w przypisaniu zestawu do tej gry na cały czas jej trwania. To samo wydanie daje bazowemu blokowi `gm` opcjonalny tekst `worldGuidance`, który generowanie świata czyta raz podczas konfiguracji, aby świat pasował do zasad, według których będzie grać drużyna.

```json
{
  "capabilityApi": { "major": 1, "minor": 25 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Warstwa może mieć tylko efekty z ustalonego zbioru, a każdy z nich usuwa opcje albo dopisuje tekst: wskazówki dodane po wskazówkach zestawu, wartości usunięte z pola wyliczeniowego, skalę trudności zastąpioną skalą tego samego rodzaju rozstrzygania oraz wpisy katalogu ukryte w selektorze edytora arkusza. Od 1.64 warstwa może też usuwać monety z walut zestawu zasad, a od 1.813 usuwać z rynku sprzedawców i towary oraz zastępować tabele łupów. Nic nie jest dodawane, więc arkusz postaci pozostaje czytelny niezależnie od warstw wybranych w grze, a warstwa nie wnosi kodu pakietu ani dodatkowego wywołania modelu. Warstwy może deklarować tylko własny plik zestawu zasad.

Deklaracja wersji jest wymagana z tego samego powodu co 1.20-1.24: Engine, który nie zna `layers` ani `gm.worldGuidance`, odrzuca cały plik zasad, więc instalacja czyta zweryfikowane bajty `ruleset.json` i odrzuca każde z tych pól przy starszej deklaracji. Bez uprawnień i bez zmian dla zestawu bez obu pól.

### Capability API 1.24: pule kości

`resolution` zestawu zasad może deklarować `"kind": "dice-pool"` zamiast `"dice-sum"`. Test rzuca wtedy tyle kości, ile podaje arkusz postaci, i liczy te, które osiągają próg, z opcjonalnymi podwójnymi sukcesami, eksplodującymi i anulującymi wynikami, pechem, wyjątkowymi sukcesami oraz zakresem kości sytuacyjnych, które GM może dodać albo odjąć przy jednym teście.

```json
{
  "capabilityApi": { "major": 1, "minor": 24 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Format arkusza się nie zmienia: to, co `dice-sum` dodaje do rzutu, tutaj oznacza liczbę kości. Ten rodzaj rozstrzygania nie wnosi więc nowego słownictwa arkusza, slotu edytora ani kodu pakietu.

Deklaracja wersji jest wymagana z tego samego powodu co 1.20-1.23: Engine, który zna tylko `dice-sum`, odrzuca cały plik zasad, więc instalacja czyta zweryfikowane bajty `ruleset.json` i odrzuca rozstrzyganie `dice-pool` przy starszej deklaracji. Bez uprawnień i bez zmian dla zestawu, który sumuje kości.

### Capability API 1.23: skalowane wartości katalogu

Wiersz wpisu katalogu może mieć opcjonalną mapę `scaled`: do czterech własnych kolumn liczbowych tego wiersza, których wartość oblicza zestaw zasad, zamiast przyjmować ją od gracza. Każda z nich to zwykłe odwołanie do wartości z opcjonalną tabelą progów, więc zasób klasy może zależeć od poziomu, a liczba użyć zdolności od wartości cechy, bez uczenia formatu nowej arytmetyki.

```json
{
  "capabilityApi": { "major": 1, "minor": 23 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

Wartość jest obliczana przy edycji arkusza, a nigdy przy jego odczycie, więc stan gry, blok promptu GM i most walki nadal czytają zapisaną liczbę.

Skalowany wiersz może znajdować się bezpośrednio w `ruleset.json` albo w zasobie `catalogs/<id>.json`. Manifest deklaruje oba pliki jako zasoby, ale nie pokazuje kluczy w ich wnętrzu, więc instalacja czyta zweryfikowane bajty obu plików i odrzuca klucz `scaled` przy deklaracji starszej niż 1.23, dokładnie tak jak `catalogs` poniżej 1.21 i `battle` poniżej 1.22. Ścisły schemat starszego Engine i tak odrzuciłby plik, który go zawiera. Bez uprawnień i bez zmian dla zestawu, którego katalogi nie zawierają wartości `scaled`.

Ta wersja dodaje też polecenie `[sheet: op="use" name="..."]`, które opłaca `mechanics.cost` wpisu katalogu oraz po jednym użyciu każdej puli wiersza utworzonej przez ten wpis. Nie wymaga ono deklaracji: czyta katalogi, które Engine już udostępnia.

### Capability API 1.22: blok battle

Zestaw zasad może zawierać opcjonalny blok `battle`, który pozwala walce korzystać z liczb z arkusza postaci: bieżącej puli będącej punktami życia, opcjonalnej puli, która staje się MP, pul, które stają się komórkami zaklęć, oraz list arkusza, których wiersze oznaczone w katalogu stają się własnymi `CombatSkill` Engine. Po zakończeniu walki wydane punkty życia, energia i komórki są zapisywane z powrotem przez te same operacje arkusza, których używają przyciski gracza.

```json
{
  "capabilityApi": { "major": 1, "minor": 22 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

To nie jest adapter walki. Arytmetyka obrażeń pozostaje po stronie Engine, a `attackRoll`, `save`, `concentration` i `perCostStep` wpisu katalogu nie są używane przez ten blok: rozstrzyganie zgodne z zasadami systemu należy do bloku `combat` zestawu zasad ([Capability API 1.26](#capability-api-126-ruleset-combat)). `coverage.combat` zachowuje własne znaczenie i most nigdy go nie odczytuje.

Blok znajduje się w `ruleset.json`, którego zawartości manifest nie pokazuje, więc instalacja czyta zweryfikowane bajty i odrzuca klucz `battle` przy deklaracji starszej niż 1.22, dokładnie tak jak `catalogs` poniżej 1.21. Ścisły schemat starszego Engine i tak odrzuciłby cały plik zasad. Bez uprawnień i bez zmian dla zestawu, który nie dostarcza bloku `battle`.

### Capability API 1.21: katalogi zestawów zasad

Zestaw zasad może dostarczać **katalogi**: nazwane zbiory gotowych wpisów (zaklęcia, zdolności klas, ekwipunek), które edytor arkusza proponuje w selektorze, żeby gracz nie wpisywał listy wiersz po wierszu. Nagłówek znajduje się w `ruleset.json` pod kluczem `catalogs`; wpisy są albo bezpośrednio w tym nagłówku, albo w osobnym zastrzeżonym zasobie, po jednym pliku na katalog:

```json
{
  "capabilityApi": { "major": 1, "minor": 21 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } },
  "files": [
    { "path": "ruleset.json", "sha256": "<sha256>", "bytes": 25767 },
    { "path": "catalogs/spells.json", "sha256": "<sha256>", "bytes": 418204 }
  ]
}
```

`catalogs/<id>.json` to zastrzeżona rodzina zasobów: nazwa pliku jest identyfikatorem katalogu, więc Engine znajduje plik na podstawie samego zestawu zasad, a żaden katalog nie może wskazać pliku innego katalogu. Zasób katalogu ma przypięty hash w `files[]` jak każdy inny zadeklarowany zasób, występuje tylko obok deklarującego go `ruleset.json` i jest odrzucany przed odczytem, gdy deklarowany rozmiar przekracza 2 MB (1 MB przed Capability API 1.340; pakiet z plikiem katalogu większym niż 1 MB deklaruje 1.340). Jego zawartość przechodzi te same kontrole co wpisy bezpośrednie, względem tego samego arkusza, więc katalog nigdy nie zapisze wiersza, którego arkusz nie mógłby pomieścić. Limit to 12 katalogów na zestaw i 2000 wpisów na katalog.

Klient pobiera katalog dopiero po otwarciu selektora, przez `GET /api/capability-packages/rulesets/catalog?rulesetId=&catalogId=&version=`. Lista zainstalowanych zestawów nigdy nie zawiera wpisów bezpośrednich, tylko ich liczbę, bo jest odczytywana przy każdym otwarciu edytora arkusza. Tekst katalogu nigdy nie trafia do promptu: GM nadal widzi tylko to, co wskazuje `gm.sheetSummary`, więc katalogi nie kosztują tokenów.

Tak jak w 1.20 deklaracja wersji jest wymagana. Sprawdzenie przy instalacji ma dwie części, bo katalogi znajdują się w pliku zasad, a nie w manifeście. Zadeklarowanie zasobu `catalogs/<id>.json` wymaga 1.21, a `ruleset.json` z kluczem `catalogs` jest odrzucany przy instalacji, gdy manifest deklaruje mniej, bo ścisły schemat starszego Engine i tak odrzuciłby cały plik zasad. Jak wcześniej, uprawnienia nie są potrzebne.

### Capability API 1.20: zestawy zasad Game mode

Zestaw zasad to reguły gry w postaci sprawdzanych danych: sposób rozstrzygania testów, który Engine już obsługuje, arkusz postaci zadeklarowany z zamkniętego zbioru elementów, odpoczynki i wskazówki do promptu GM. Pakiet dostarcza go jako zasób o zastrzeżonej nazwie `ruleset.json`, wykrywany zgodnie z konwencją tak samo jak `gm-verbs.json`: wpisany w `contributions.assets.paths` i z przypiętym hashem w `files[]`.

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 20 },
  "id": "ruleset-5e-2014",
  "kind": ["ruleset"],
  "permissions": [],
  "entrypoints": {},
  "contributions": { "assets": { "paths": ["ruleset.json"] } },
  "files": [{ "path": "ruleset.json", "sha256": "<sha256 of the file>", "bytes": 25767 }]
}
```

Przykład pokazuje tylko klucze istotne dla zestawu zasad; zwykłe pola manifestu (`name`, `version`, `description`, `engine`, `builtAgainst`) nadal są wymagane.

Pakiet zestawu zasad nie potrzebuje uprawnień, punktu wejścia serwera ani klienta, ani agenta. Typ i zasób idą w parze: pakiet typu `ruleset` musi wymieniać `ruleset.json`, a pakiet wymieniający `ruleset.json` musi deklarować ten typ, więc zestaw zasad nie przedostanie się pod innym typem. Nic w pliku nie jest wykonywane: nie ma w nim wyrażeń tekstowych, a mechanika, której nie wyraża żaden rodzaj rozstrzygania, to zmiana w Engine dodająca nowy rodzaj, a nie coś, co może zrobić zestaw zasad. Format opisuje przewodnik dla autorów, [`writing-rulesets.md`](../extending/writing-rulesets.md), a kod, który go odczytuje – [Architektura trybu Game mode](game-mode-architecture.md).

Deklaracja wersji jest wymagana. Pakiet zestawu zasad nic nie robi w Engine, który nie umie go odczytać, więc manifest wymieniający `ruleset.json` musi deklarować Capability API 1.20, a starszy Engine czysto odmawia instalacji.

Engine odrzuca zasób przed odczytem, gdy deklarowany rozmiar przekracza 512 KB (256 KB przed Capability API 1.340; pakiet, którego plik zasad przekracza 256 KB, deklaruje 1.340), ponownie sprawdza go względem hasha z instalacji i waliduje ścisłym wspólnym schematem (`packages/shared/src/schemas/ruleset.schema.ts`). Plik, którego nie da się użyć, zostaje pominięty z jednym wpisem dziennika, który wskazuje pakiet i kilka pierwszych błędów `path: message`. Gdy dwa pakiety deklarują ten sam identyfikator zestawu, wygrywa pierwszy według kolejności identyfikatorów pakietów, a drugi jest pomijany z wpisem dziennika. `engine-legacy` i `traditional` to identyfikatory należące do Engine, których plik nie może zająć.

Gra przypisuje sobie zestaw zasad raz, przy tworzeniu, jako `chat.metadata.gameRuleset`. Brak przypisania oznacza własne zasady Engine, dokładnie jak wcześniej. Przypisanie, którego instalacja nie może spełnić (pakietu już nie ma albo zainstalowana definicja jest starsza niż przypisana wersja), jest zgłaszane jako niedostępne i nigdy nie jest interpretowane jako inny zestaw. Przypisanie sprawdza identyfikator zestawu oraz pakiet, który go dostarczył, więc inny pakiet z tym samym identyfikatorem nie przejmie istniejącej gry.

### Capability API 1.73: agenci awatarów

Engine hostuje dwóch agentów awatarów: `2d-avatars` (sprite'y PNGTuber i awatary mesh) oraz `3d-avatars` (modele VRM). Ich pakiety zawierają niewiele: każdy zawiera definicję agenta, domyślne prompty, pliki lokalizacji i wpis w katalogu. Wszystko inne należy do Engine: przechowywanie danych osobno dla każdego właściciela w `DATA_DIR/avatar-models/`, import, leniwie ładowane renderery, konfiguracja na stronie każdego agenta w edytorze agenta, reżyser strumienia, klasyfikator wyrazów twarzy i trasy generowania. Wspólny kontrakt to `packages/shared/src/types/avatars.ts` (jego schematy są w `schemas/avatars.schema.ts`), a część kliencka to `packages/client/src/features/avatars/contract.ts`. Przewodnik dla użytkownika to [`docs/agents/avatars.md`](../agents/avatars.md).

Nie ma nowego pola manifestu. Pakiet awatarów deklaruje schemat w wersji 2 i Capability API 1.73, więc Engine bez tych powierzchni odmawia instalacji, zamiast wyświetlać agenta, który niczego nie pokazuje. Oba pakiety są w oficjalnym katalogu. Prompty generowania agenta 2D są dostarczane jako kolekcja szablonów promptów `avatarGenerationTemplates` w jego `defaultSettings`, z identyfikatorami w `AVATAR_PROMPT_TEMPLATE_IDS`; edytor agenta scala je i przywraca do wartości domyślnych tak jak każdą inną wbudowaną kolekcję szablonów.

### Capability API 1.72: pakiet map dla Experience

Pakiet `game-surface` konfigurowany w kreatorze Game (`gameSurface.setup`, 1.18) może dostarczyć pakiet map przy schemacie w wersji 2 i Capability API 1.72: własny zestaw realiów świata (setting kit), gotowe światy zbudowane na tym zestawie realiów i własny zestaw kafelków. Każdy z nich to plik do udostępniania, który Game mode i Pixelforge już odczytują i zapisują (plik `.worldkit.json`, pliki `.world.json` i plik `.tilepack.json`), a zarazem zadeklarowany zasób przypięty hashem.

```json
{
  "gameSurface": {
    "setup": {},
    "mapPack": {
      "kit": "map/riverlands.worldkit.json",
      "worlds": ["map/upriver.world.json", "map/downriver.world.json"],
      "tiles": "map/riverlands.tilepack.json"
    }
  },
  "assets": {
    "paths": [
      "map/riverlands.worldkit.json",
      "map/upriver.world.json",
      "map/downriver.world.json",
      "map/riverlands.tilepack.json"
    ]
  }
}
```

`worlds` (maksymalnie 32) i `tiles` są opcjonalne. Plik świata może zawierać skrypt fabuły swojego świata, który trafia do pakietu razem z mapą jako jej część. Plik świata w wersji 2 zawiera też `snapshot` świata, czyli świat w takiej postaci, w jakiej powstał: Engine, którego generator światów od tego czasu się zmienił, odczytuje świat z tej migawki dokładnie w takiej postaci, w jakiej powstał, więc pakiet działa dalej po aktualizacjach Engine. Zapisuj pliki przyciskiem **Download** (pobranie) przy grze albo świecie z biblioteki (lub przez `GET /api/game/:chatId/world/file`), bo tak zapisane pliki zawierają migawkę. Plik pakietu może mieć najwyżej 8 MB, czyli tyle, ile największy plik do udostępniania odczytywany przez Engine (zestaw kafelków ma własne, mniejsze limity), więc świata z większym plikiem (migawka bardzo dużego świata) nie da się dostarczyć w pakiecie. Świat, którego fabuła ustawia `intro`, wymaga Capability API 1.339 (zobacz [Wiadomość otwierająca](writing-story-scripts.md#the-intro-message)). `tiles` może być graficznym zestawem kafelków (zestaw kafelków w wersji 2: arkusze PNG na siatce pól, ze sprite'ami zajmującymi kilka pól), co wymaga Capability API 1.80; Engine dekoduje i sprawdza jego arkusze raz na wersję pakietu. Gdy Experience jest włączone, nowa gra jest związana z zestawem realiów pakietu; jeśli pakiet dostarcza światy, gracz wybiera jeden z nich (razem z fabułą) i nie tworzy innego. Wyłączenie Experience przywraca graczowi własne wybory. `POST /api/game/create` wymusza tę samą blokadę. Gra zachowuje swój zestaw realiów i świat jak każda inna, więc działa dalej po usunięciu pakietu, a dopóki pakiet jest zainstalowany, rysuje mapę świata i miasta kafelkami z pakietu.

Engine odczytuje pliki zweryfikowaną ścieżką zasobów (deklarowany rozmiar najwyżej 8 MB na plik, hash sprawdzany ponownie) i sprawdza je tak samo jak pliki do udostępniania. Pakiet jest odrzucany w całości, z podaniem powodu, gdy któregoś pliku nie da się odczytać, gdy świat powstał na innym zestawie realiów albo do niego nie pasuje lub gdy bajty pliku nie są tymi zainstalowanymi; Experience nie może wtedy rozpocząć gry. Zestaw zasad nigdy nie jest częścią pakietu map: Experience, które potrzebuje własnych zasad, dostarcza osobny pakiet zestawu zasad.

#### Capability API 1.344: pakiety stworzeń

`mapPack.creatures` wymienia do 8 plików `.creaturepack.json` (każdy to zadeklarowany zasób, odczytywany i sprawdzany tak, jak biblioteka odczytuje pakiet stworzeń). W grze danego Experience każda walka szuka grafiki stworzenia najpierw w tych pakietach, w ich kolejności, a następnie w pakiecie stworzeń wybranym w bibliotece.

#### Capability API 1.345: muzyka

Od 1.345 zasoby pakietu mogą zawierać dźwięk: `.ogg`, `.mp3` lub `.wav`, każdy do 16 MB. `mapPack.music` określa utwory Experience i momenty ich odtwarzania:

```json
"music": {
  "tracks": [
    { "id": "valley", "path": "music/valley.ogg", "title": "The Held Valley" },
    { "id": "town", "path": "music/thrushwick.ogg" },
    { "id": "fight", "path": "music/fight.ogg" }
  ],
  "default": "valley",
  "combat": "fight",
  "places": [{ "place": "p3", "track": "town" }]
}
```

Każdy utwór jest też zadeklarowanym zasobem, a każdy wskazany identyfikator utworu należy do `tracks`. Miejsce w `places` to miejsce jednego ze światów pakietu, wskazane identyfikatorem. Poza walką gra odtwarza utwór miejsca, w przeciwnym razie utwór najbliższego miejsca, w którego obrębie się znajduje i które ma utwór, a w dalszej kolejności `default`; podczas walki – `combat`. Akcja `music` fabuły (zobacz [Pisanie skryptów fabuły Game mode](writing-story-scripts.md)) włącza jeden z utworów z pierwszeństwem przed wszystkimi tymi ustawieniami, dopóki akcja się nie zakończy. Jeśli żadne z nich nie obowiązuje, gra własna muzyka Engine. Gracz, który wybrał własne źródło muzyki (Music DJ, Spotify), słyszy je zamiast niej: jego wybór zawsze wygrywa.

#### Capability API 1.346: ludzie

`mapPack.people` to plik `.people.json` (zadeklarowany zasób), który dodaje grafikę i szczegóły nazwanych osób ze światów pakietu. Ludzie pochodzą z samego świata, wygenerowani i nazwani albo dodani ręcznie w jego zmianach (w narzędziu Pixelforge lub zakładce World), więc stoją w swoich miejscach jak wszyscy inni; plik określa, kim są:

```json
{
  "peopleVersion": 1,
  "people": [
    {
      "person": "p3-e1",
      "portrait": "people/maud.png",
      "expressions": { "happy": "people/maud-happy.png", "angry": "people/maud-angry.png" },
      "sprite": "maud-walk",
      "description": "Keeper of Thrushwick's bells, older than she lets on.",
      "voice": "Slow, warm, and fond of proverbs about weather.",
      "lore": [{ "keys": ["bells", "bell tower"], "content": "The bells have rung the year out for 200 years." }]
    }
  ],
  "lore": [{ "name": "The Held Autumn", "keys": ["autumn", "harvest"], "content": "The year has not turned." }]
}
```

- `person` to identyfikator osoby z jednego ze światów pakietu (`<place id>-<n>` albo `-e<n>` dla osoby dodanej ręcznie), a osoba ta musi mieć w nim imię.
- `portrait` i `expressions` (`neutral`, `happy`, `sad` i pozostałe wyrazy twarzy narracji) to obrazy wśród zasobów pakietu. Portret pojawia się w zakładce Journal, gdy gracz spotka tę osobę, a jej wyrazy twarzy są używane przy wypowiadanych przez nią kwestiach.
- `sprite` to postać z własnych (graficznych) kafelków pakietu, używana podczas chodzenia po mapach miast i miejsc zamiast postaci dobieranej automatycznie.
- `description`, `voice` i `lore` stają się lorebookiem tworzonym przy każdej nowej grze Experience (_nazwa Experience_: ludzie), aktywnym od pierwszej tury: jeden wpis na osobę, przywoływany jej imieniem, jeden na wpis `lore` według jego własnych słów kluczowych i jeden na wpis własnego `lore` pliku.

#### Capability API 1.347: towarzysze

Osoba może być towarzyszem: kimś, kogo drużyna może przyjąć, aby brak leczenia, zwiadu czy światła w ciemności nigdy nie uniemożliwiał jej zrobienia tego, czego wymaga fabuła.

```json
{
  "person": "p3-4",
  "portrait": "people/hob.png",
  "companion": {
    "role": "Healing and herb lore",
    "sheets": {
      "5e-2014": {
        "v": 1,
        "level": ["level"],
        "builds": [
          { "at": 1, "build": { "abilities": { "wis": 16 }, "fields": { "level": 1, "class": "Cleric" } } },
          { "at": 3, "build": { "abilities": { "wis": 16 }, "fields": { "level": 3, "class": "Cleric" } } }
        ]
      }
    }
  }
}
```

- `sheets` zawiera arkusz dla każdego zestawu zasad, w którym towarzysz może dołączyć do gry, według identyfikatora zestawu. `v` to wersja arkusza zestawu zasad, dla której napisano konfiguracje (starsze są migrowane tak jak zapisane arkusze).
- `level` wskazuje pola arkusza zawierające poziom postaci w tym zestawie zasad, sumowane ze sobą (arkusz wieloklasowy ma po jednym na klasę). Pola poziomu każdej konfiguracji muszą sumować się do jej `at`, a konfiguracje muszą być uporządkowane rosnąco.
- Towarzysz dołącza z konfiguracją dla najwyższego poziomu osiągniętego przez drużynę (z najniższą, gdy drużyna jest poniżej wszystkich), a po każdej turze przechodzi do wyższej konfiguracji, gdy drużyna osiągnie jej poziom. Arkusz rozwinięty przez gracza powyżej swojej konfiguracji pozostaje nietknięty i nic go nie obniża. Zdrowie, pule i stany są przechowywane osobno, więc awans je zachowuje. Dostarcz konfigurację dla każdego poziomu, na którym towarzysz ma być grywalny.
- Fabuła przyjmuje ich i odprawia akcjami `recruit` oraz `dismiss`. Mistrz Gry dostaje informacje, kim są towarzysze, gdzie przebywają i co wnoszą, i może przyjąć tylko ich (`[party_change]` wskazujące kogokolwiek innego jest odrzucane); własne postacie gracza z biblioteki nadal mogą dołączać.
- Towarzysz dołącza jak każda zwerbowana postać: znajduje się na liście drużyny, ma kartę i arkusz oraz walczy w walce taktycznej. W grze z zestawem zasad, dla którego nie ma arkusza, dołącza z pustym.

Plik ludzi z towarzyszami wymaga 1.347; bez nich – 1.346. Fabuła przyjmująca lub odprawiająca kogoś wymaga 1.347, a każda wskazana osoba musi być towarzyszem w pliku ludzi pakietu.

#### Capability API 1.350: sprawdzanie pakietu przed eksportem

Aplikacja do tworzenia treści (Pixelforge) może poprosić Engine o sprawdzenie całego pakietu map przed eksportem pakietu, dokładnie tak, jak odczytywany jest pakiet zainstalowany, bez jego instalowania:

```
POST /api/game/experience/check
{ "mapPack": { ...the manifest's gameSurface.mapPack block },
  "files": { "map/valley.worldkit.json": { ...parsed JSON }, ... },
  "assets": [{ "path": "people/maud.png", "bytes": 48213 }, { "path": "music/valley.ogg", "bytes": 3100000 }] }
```

`files` zawiera każdy plik JSON wskazany przez blok (zestaw realiów, światy, kafelki, pakiety stworzeń, ludzi), już sparsowany; `assets` wymienia pozostałe zasoby pakietu (obrazy, dźwięk) według ścieżki i rozmiaru. Odpowiedź to `{ "ok": true | false, "minor": <n>, "issues": [{ "path": "...", "message": "..." }] }`: `minor` to wymagana przez pakiet wersja podrzędna Capability API (1.`minor`), a `issues` wskazuje każdy problem kluczem bloku (`mapPack.music.default`) albo plikiem, w którym występuje. Wszystkie problemy z regułami samego manifestu (zadeklarowane zasoby, identyfikatory utworów, rozmiary dźwięku) są zgłaszane; sprawdzanie plików zatrzymuje się na pierwszym problemie, tak jak przy instalacji.

#### Capability API 1.351: utrzymywane pory roku

Fabuła świata może utrzymywać w miejscach porę roku niezależnie od daty (`seasons` i akcja `season`: zobacz [Pisanie skryptów fabuły Game mode](writing-story-scripts.md#seasons)), a pola bitwy świata mogą mieć namalowane pory roku (wiersze `seasons` i `seasonKeys`). Pakiet map z którymkolwiek z tych elementów wymaga 1.351. Mapa świata odczytuje takie miejsca jako `seasons` (identyfikator miejsca na porę roku, `*` dla całego świata) z `GET /api/game/:chatId/overworld`; gotowe pole bitwy zawiera początkowe pory roku kafelków jako `seasons`, z kluczami `"x,y"`.

<a id="capability-api-1355-ruleset-overlays"></a>

#### Capability API 1.355: nakładki zestawów zasad

Pakiet map Experience może rozszerzać zestawy zasad jego gier, dopóki Experience jest włączone: o własne stworzenia, stany i przedmioty, których dostarczanie nie należy do pakietu zestawu zasad.

```json
"mapPack": { "kit": "...", "rulesets": [{ "ruleset": "5e-2014", "overlay": "rules/5e.overlay.json" },
                                        { "ruleset": "dnd5e", "overlay": "rules/dnd5e.overlay.json" }] }
```

Każdy plik `.overlay.json` (zadeklarowany jako zasób, tak jak inne pliki pakietu) dotyczy jednego zestawu zasad, wskazanego identyfikatorem. Zestaw zasad zaimportowany z pliku (`local/<id>`) albo repozytorium (`<owner>/<id>`) używa nakładki dla swojego identyfikatora bez prefiksu, chyba że pakiet wskazuje też jego dokładny identyfikator:

```json
{ "overlayVersion": 1,
  "creatureTags": [{ "id": "unreaped", "label": "Unreaped" }],
  "conditions": [{ "condition": "owed_frost_held", "effects": ["own-attacks-disadvantage"] }],
  "sheetConditions": [{ "id": "owed_frost_held", "label": "Held by the Frost" }],
  "creatures": [{ "id": "the-owed", "label": "The Owed", "creature": { ... } }],
  "catalogs": { "magic_items": [{ "id": "lantern-of-dusk", ... }] } }
```

`creatureTags` dołącza do `combat.creatureTypes.tags` zestawu zasad, `conditions` do jego `combat.conditions`, `sheetConditions` do jego `sheet.live.conditions`, `creatures` do jego katalogu `creatures`, a każda lista z `catalogs` do katalogu o danym identyfikatorze. Gra z tym zestawem zasad i włączonym Experience używa zestawu z całą tą scaloną zawartością (walki fabuły, `give`, własne użycia Mistrza Gry), a scalony zestaw zasad jest ponownie sprawdzany w całości: nakładka, której wpisy do niego nie pasują albo która ponownie używa identyfikatora już obecnego w zestawie zasad, jest pomijana w całości, a gra używa zestawu w dotychczasowej postaci. `POST /api/game/experience/check` scala każdą nakładkę z jej zainstalowanym zestawem zasad i zgłasza to, co nie pasuje.

Od Capability API 1.367 nakładka może dodawać też tory arkusza, `"tracks": [{ "id": "owing", "label":
"Owing", "min": 0, "max": 20, "default": 0 }]`, o strukturze `sheet.live.tracks` zestawu zasad, do których dołączają: tor zadeklarowany przez nakładkę jest pokazywany na arkuszu i zmieniany poleceniami arkusza, a Held Ground fabuły albo zasada światła planszy mogą go oznaczać. Pakiet z nakładką dodającą tory wymaga 1.367.

#### Capability API 1.357: wygląd lochów i opisy ręcznych map dla mistrza gry

Ręcznie wykonane mapy Experience mogą mieć własny wygląd, nie tylko zestawy jaskini, krypty, świątyni i stacji z biblioteki, a Mistrz Gry może dostawać ich własne opisy.

```json
"mapPack": { "kit": "...", "dungeons": ["looks/corn-maze.tilepack.json", "looks/snowfield.tilepack.json"] }
```

Każdy to graficzny zestaw kafelków (`tilePackVersion` 2) o układzie zestawu lochu: `dn_floor`, `dn_wall`, `dn_liquid`, od `dn_prop0` do `dn_prop7` (`dn_liquid` może mieć elementy krawędziowe, jak zestaw z biblioteki). Musi rysować co najmniej `dn_floor` i `dn_wall`; pozostałe elementy używają zastępczo jednolitych kolorów. Ręczna mapa (`edits.maps`), której `pack` wskazuje jeden z ich identyfikatorów, jest rysowana z jego użyciem, z pierwszeństwem przed pakietem biblioteki o tym identyfikatorze. Dwa zestawy nie mogą mieć tego samego identyfikatora.

Ręczna mapa może też zawierać własny opis dla Mistrza Gry:

```json
"words": { "floor": "stubbled earth", "wall": "walls of standing corn", "liquid": "a ditch of rainwater",
           "props": ["a scarecrow", null, "a corn-dolly shrine"] }
```

`props` to jeden wpis na miejsce obiektu, od 0 do 7 (`null` dla nieopisanego miejsca). Mistrz Gry dostaje wtedy opis mapy jako "Ręcznie wykonane miejsce (ziemia ze ścierniskiem, ściany ze stojącej kukurydzy), z rowem deszczówki; w nim: strach na wróble (2), kapliczka kukurydzianej lalki", zamiast samej informacji, że wykonano ją ręcznie. Obie funkcje wymagają Experience deklarującego 1.357.

<a id="capability-api-1359-items-that-cost-a-story-number"></a>

#### Capability API 1.359: przedmioty zużywające liczbę fabuły

Nakładka może wskazywać przedmioty, których użycie zużywa jedną z flag liczbowych fabuły Experience (albo ją zwiększa):

```json
{
  "overlayVersion": 1,
  "storyUses": [{ "item": "magic_items/jar-of-someone-elses-death", "flag": "debts_settled", "add": -2, "atLeast": 2 }]
}
```

`item` to `catalog/entry` scalonego zestawu zasad (wliczając własne przedmioty nakładki), wskazany jeden raz. Podczas walki użycie tego przedmiotu (przedmiotu z arkusza działającej postaci) jest odrzucane, gdy flaga, z uwzględnieniem niezapisanych jeszcze wydatków, jest poniżej `atLeast`: "Jar of Someone Else's Death wymaga 2 Debts Settled; drużyna ma 1." Użycie przyjęte przez walkę jest zachowywane w grze, a następna tura fabuły zapisuje je jeden raz (`spend="<id>"`, przez Engine), w granicach `min` i `max` flagi, i mówi Mistrzowi Gry, ile kosztowało. Każda flaga musi być flagą liczbową jednej z fabuł pakietu. Pakiet map ze `storyUses` wymaga 1.359.

#### Capability API 1.360: drużyny powyżej sześciu osób i towarzysze, którzy nigdy nie walczą

Warianty walki fabuły mogą dotyczyć drużyn większych niż sześcioosobowe albo nie mieć górnej granicy (`"party": { "min": 7 }`), a warunek fabuły może pytać o liczebność drużyny (`{ "partySize": { "is": ">=", "value": 7 } }`; zobacz [Pisanie skryptów fabuły Game mode](writing-story-scripts.md#conditions)).

Towarzysz z pliku ludzi może nigdy nie walczyć:

```json
{ "person": "p3-7", "companion": { "role": "Keeps the ledger", "noncombatant": true, "sheets": { ... } } }
```

Niewalczący towarzysz podróżuje z drużyną, a Mistrz Gry dostaje informację, że ten towarzysz nigdy nie walczy, ale nie liczy się do liczebności drużyny (dla wariantów walk i warunków `partySize`) i nie trafia do jej walk. Plik ludzi zawierający taką postać wymaga 1.360.

### Capability API 1.372: wartości konfiguracji GM

`contributions.gameSurface.setup.defaults` określa wartości, którymi kreator Game wypełnia pola po wybraniu Experience przez gracza. Zapisuje je zakładka Experience narzędzia Pixelforge. Każdy klucz jest opcjonalny, a gracz nadal może zmienić każdą wartość:

```json
"setup": {
  "defaults": {
    "name": "The Held Autumn",
    "genre": ["Fantasy"],
    "setting": "Sallowmarch, a valley where nothing has died for forty years.",
    "tone": ["Whimsical", "Dark"],
    "difficulty": "Normal",
    "rating": "sfw",
    "language": "English",
    "combatStyle": "tactical",
    "playerGoals": "Find out why the year will not turn.",
    "preferences": "Quiet dread over gore.",
    "gameSpecialInstructions": "Keep the valley's names.",
    "artStylePrompt": "Muted autumn watercolour.",
    "intro": { "mode": "defined", "text": "The leaves have not fallen in nine years.", "locked": true }
  }
}
```

- `name`: najwyżej 100 znaków.
- `genre` i `tone`: po 1 do 12 nazw, każda do 60 znaków, bez przecinków. Po połączeniu każda lista mieści się w 200 znakach.
- `difficulty`: `Casual`, `Normal`, `Hard` lub `Brutal`.
- `rating`: `sfw` lub `nsfw`.
- `combatStyle`: `classic`, `tactical` lub `narrated` (1.878).
- Limity tekstu: `setting` 4 000 znaków, `language` 100, `playerGoals` i `preferences` 2 000, `gameSpecialInstructions` 2 000, `artStylePrompt` 500.

`intro` to wiadomość otwierająca Mistrza Gry (1.339), z takimi samymi zasadami jak `intro` skryptu fabuły (zobacz [Pisanie skryptów fabuły Game mode](writing-story-scripts.md#the-intro-message)). To jedyna blokowana wartość. Zablokowana wiadomość otwierająca jest w kreatorze tylko do odczytu, a gra zaczyna się od niej niezależnie od tego, co wyśle konfiguracja. Gra zachowuje wiadomość w postaci z początku gry (`chat.metadata.gameExperienceIntro`). Ma ona pierwszeństwo przed własnym `intro` fabuły. Import pliku konfiguracji zachowuje własne wartości, a wyłączenie Experience pozostawia wypełnione wartości bez zmian.

### Capability API 1.373: pliki Experience

Experience zawierające wyłącznie obrazy, muzykę i dane może być przenoszone jako jeden plik `<id>.experience.json` zamiast archiwum zip pakietu. Gracze importują go w sekcji Experiences kreatora Game przyciskiem **Import an experience file** (import pliku Experience); nie wymaga on katalogu agentów.

Manifest ma `"kind": ["experience"]` i nic więcej w `kind`, wymaga `capabilityApi` 1.373 lub nowszego i nie zawiera kodu: `entrypoints` to `{}`, `permissions` jest puste, nie ma `restartRequired` ani `prepareBeforeStart`, a `contributions.slots` to dokładnie `["game-surface"]`. Każdy plik w `files` ma rozszerzenie `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.ogg`, `.mp3`, `.wav` lub `.json`. Pakiet nie rysuje własnej powierzchni gry; Experience działa przez swoje wkłady `gameSurface` (konfigurację, mapy, światy, pakiety stworzeń, muzykę).

Plik to JSON z kluczami w tej kolejności:

```json
{"format":"marinara-experience","version":1,
"manifest":{ ... },
"files":{
"art/portrait.png":"iVBORw0KGgo...",
"music/theme.ogg":"T2dnUwAC..."
}}
```

- `manifest` to opisany powyżej manifest pakietu, najwyżej 1 MB, i znajduje się przed wszystkimi plikami.
- `files` przypisuje każdej ścieżce z `files` manifestu jej bajty w standardowym base64 (dopełnienie tylko na końcu, bez białych znaków ani znaków nowej linii wewnątrz). Każdy wymieniony plik występuje dokładnie raz i nie ma żadnych innych.
- Ścieżki są zapisane bez sekwencji ucieczki, więc ścieżka z cudzysłowem, ukośnikiem odwrotnym, znakiem sterującym albo samotnym surogatem jest odrzucana.

Zanim cokolwiek zostanie wysłane, kreator odczytuje tylko początek pliku, do końca manifestu, i pokazuje przegląd: nazwę, wersję i opis, rozmiar importu, udział obrazów, muzyki i danych oraz przyciski Import i Don't import. Import wysyła plik do `POST /api/capability-packages/experience-file` (typ zawartości `application/vnd.marinara.experience+json`). Serwer odczytuje go w miarę napływania, zapisuje każdy plik do folderu tymczasowego i sprawdza rozmiar oraz `sha256` względem manifestu. Niedopasowany plik, brakujący lub dodatkowy plik, ucięty plik albo wersja starsza niż zainstalowana są odrzucane, a nic z zapisanego nie zostaje zachowane.

Następnie zawartość każdego pliku musi odpowiadać jego rozszerzeniu. Obrazy przechodzą kontrolę sygnatury używaną przy imporcie kart postaci (`isAllowedImageBuffer`) i muszą mieć typ wskazany przez rozszerzenie, więc strona albo SVG nazwane `.png` są odrzucane. Są przechowywane bez metadanych: PNG zachowuje tylko fragmenty służące do rysowania (bez `tEXt`, `zTXt`, `iTXt`, `eXIf` ani `iCCP`); JPEG usuwa segmenty APP poza JFIF i Adobe oraz komentarze (więc orientacja EXIF nie zostaje zachowana); GIF usuwa komentarze, zwykły tekst i rozszerzenia aplikacji poza liczbą powtórzeń; WebP usuwa fragmenty EXIF, XMP i ICC. Muzyka musi być poprawnym plikiem Ogg Vorbis lub Opus (sprawdzana jest suma kontrolna każdej strony; komentarze i okładka są zerowane w miejscu), MP3 (z usuniętymi tagami ID3 i APE) albo WAV (zachowane są tylko fragmenty `fmt `, `fact` i `data`). Pliki danych muszą być plikami JSON w UTF-8. Wszystko po końcu obrazu lub dźwięku jest odrzucane. Zainstalowany manifest zapisuje rozmiary i hashe przechowywanych plików. Nowsza wersja zastępuje zainstalowaną, tak jak aktualizacja katalogu. Plik Experience nie może zastąpić pakietu innego rodzaju o tym samym identyfikatorze.

Experience nigdy nie jest przyjmowane jako archiwum zip pakietu. Katalog agentów wymienia je tylko z adresem URL artefaktu kończącym się na `.experience.json`. Engine instaluje ten plik przez ten sam czytnik, kontrole i usuwanie metadanych i odrzuca go, jeśli jego manifest nie jest tym wymienionym w katalogu. Wpis katalogu będący Experience (`kind` równe `experience` albo slot `game-surface`) z dowolnym innym artefaktem jest odrzucany przed pobraniem czegokolwiek, a instalacja katalogu przy pierwszym uruchomieniu pomija Experiences. Zainstalowane już Experiences nadal działają.

Pixelforge 0.45.0 eksportuje Experience jako taki plik i otwiera tylko pliki Experience.

### Capability API 1.18: konfiguracja Experience w kreatorze Game

Pakiet `game-surface` może zadeklarować `contributions.gameSurface.setup` przy schemacie w wersji 2 i Capability API 1.18. Engine zachowuje siedem zwykłych kroków konfiguracji, w tym Party, cele, modele i lorebooki. Experiences są dostępne tylko przy nowych grach; ponowne otwarcie konfiguracji istniejącej gry zachowuje jej Experience i konfigurację pakietu. Pakiety bez tej deklaracji zachowują dawny dialog konfiguracji.

```json
{
  "setup": {
    "seed": { "key": "seed", "label": "World seed" },
    "config": { "generate": true, "packWanted": true },
    "requires": { "enableCustomWidgets": false }
  }
}
```

Wszystkie trzy pola są opcjonalne. Zadeklarowane ziarno pojawia się pod wybranym Experience z przyciskiem **Randomize** (Losuj). Ziarno to liczba całkowita bez znaku od 0 do 4294967295; wartość pusta, ułamkowa, ujemna, w zapisie wykładniczym albo szesnastkowym blokuje **Start** (Rozpocznij). Host zapisuje liczbowe ziarno i zadeklarowane stałe w `experienceConfig`; `config` nie może zawierać klucza ziarna. Stałe po serializacji muszą mieścić się w 8 000 znaków. Etykieta ziarna to tekst wyświetlany autorstwa pakietu; pomiń ją, aby użyć zlokalizowanej etykiety Engine.

Zadeklarowane wymaganie dotyczące widgetów jest egzekwowane, dopóki Experience jest aktywne. Host ustawia kontrolkę na zadeklarowaną wartość, blokuje ją i wyjaśnia, które Experience ją ustawiło. Import pliku konfiguracji nie może nadpisać zadeklarowanej wartości. Wcześniejszy wybór gracza pozostaje nietknięty i wraca, gdy tylko Experience zostanie wyłączone. Dla tych Experiences kontrolki konfiguracji mapy przestrzennej są ukryte, więc nie uruchamia się osobny szkic mapy, szablon ani kreator.

Krok **Lorebooks** (Lorebooki) pozwala wybrać do 100 pojedynczych włączonych wpisów, także z niepodłączonych książek. Wyłączone książki i wpisy oraz wykluczenia czatu są respektowane. Identyfikatory trafiają do `GameSetupConfig.activeLorebookEntryIds`. W `/game/setup` są to dodatkowe wymuszone wpisy: pomijają losowanie prawdopodobieństwa, ale zachowują zwykłe limity tokenów. Lore globalne, powiązane z postaciami i podłączone nadal uczestniczy w zwykłym skanowaniu. Pakiety mogą odczytać te same wybrane identyfikatory z konfiguracji na potrzeby własnego żądania generowania świata. Importowane identyfikatory wpisów, których nie ma na tym komputerze, są zgłaszane i pomijane.

Import pliku konfiguracji odtwarza zainstalowane, zgodne Experience i jego poprawne liczbowe ziarno, ale odrzuca dowolną konfigurację pakietu. Stałe są ponownie dostarczane przez bieżący manifest. Plik bez użytecznego ziarna Experience pozostawia wstępnie wylosowane ziarno bez zmian. Istniejące gry pomijają import Experience z wyjaśnieniem. Migawki utworzenia zachowują nazwę Experience i ziarno do podsumowania konfiguracji.

Gdy świat musi być przygotowany przed pierwszą turą, niezależnie użyj istniejącej deklaracji gotowości startowej. Zadeklaruj API 1.18 jako minimum pakietu; starsze hosty nie potrafią zinterpretować tej deklaracji konfiguracji.

### Capability API 1.71: odczyt wiadomości tak, jak czytają je agenci

W trybie Roleplay wiadomość może zawierać szepty, które nie należą do jej `content`. Czyta je każdy agent uruchamiany przez Engine, a pakiet, który sam czyta czat, może teraz odczytać ten sam tekst. Każdy rekord z `persistence.listMessages(chatId)` dostaje pole `agentContent`: wiadomość w takiej postaci, w jakiej czytają ją agenci Engine. Każdy szept stoi w swoim miejscu, oznaczony jako `[Private whisper to <name>: …]`, a wiadomość, która jest tylko szeptem, czyta się jako jej szepty. Zamaskowane określenie występuje jako `[mask: show="…" truth="…"]`; gracz czyta tylko `show`. Dokument przekazany przez postać, na przykład list, następuje po wiadomości. Prywatne notatki gracza są pomijane.

`agentContent` występuje tylko w czatach w trybie Roleplay. Brakuje go w innych trybach i w hostowanym pokoju gry wieloosobowej, gdzie wszyscy widzą, co piszą agenci. `content` nigdy się nie zmienia: nadal jest tekstem publicznym. `extra` też się nie zmienia: to zapisane dane wiadomości, ze wszystkimi szeptami, w każdym trybie. Nigdy nie pokazuj tekstu zbudowanego na jego podstawie graczom ani postaciom, dla których szept nie był przeznaczony, i nigdy nie pokazuj prawdy z maski.

```ts
const messages = await api.runtime.persistence.listMessages(chatId);
const history = messages.map((message) => message.agentContent ?? message.content);
```

Starszy Engine pomija to pole, więc pakiet, który czyta `agentContent ?? content`, nie musi deklarować 1.71. Potrzebuje uprawnienia `chat-read`, tak jak `listMessages`. Szepty są prywatne: wszystko, co pakiet napisze na ich podstawie, na przykład notatka albo wspomnienie, może dotrzeć do postaci, dla których szept nie był przeznaczony.

### Capability API 1.68: embedding zapytań wyszukiwania jako zapytań

`embeddings.embed(texts, signal?, inputType?)` przyjmuje trzeci argument: dla tekstu wyszukiwania, na przykład zapytania przywoływania, przekaż `"query"`. Domyślnie teksty mają typ `"document"`. Niektóre modele embeddingów oczekują prefiksu przed zapytaniami, a niektóre także przed dokumentami: e5 i nomic-embed-text mają po jednym prefiksie dla zapytań i dla dokumentów, a Snowflake Arctic Embed v2 dodaje prefiks tylko do zapytań. Engine dodaje właściwy prefiks. Gdy embedding zapytania powstaje tak jak dla dokumentu, przywoływanie działa gorzej. Inne modele, w tym wbudowany MiniLM, nie dostają prefiksu w żadnym z tych przypadków. Typ danych wejściowych nie zmienia `spaceId`, więc zapisane wektory pozostają porównywalne i niczego nie trzeba ponownie przeliczać.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const [queryVector] = (await embeddings.embed([query], signal, "query")) ?? [];
const memoryVectors = await embeddings.embed(memoryTexts, signal); // documents
```

Starszy Engine ignoruje trzeci argument, więc pakiet może zawsze go przekazywać i nie musi deklarować 1.68. Przekazuj typ danych wejściowych jako trzeci argument, nigdy w obiekcie opcji: starszy Engine przekazuje drugi argument bezpośrednio dostawcy jako sygnał przerwania.

### Capability API 1.67: otwieranie postaci w edytorze

Widok w przeglądarce dostaje `openCharacter(characterId, { tab })`. Otwiera edytor postaci, a jeśli podano zakładkę, od razu na niej, więc pakiet może skierować użytkownika do pola karty postaci, które czyta. Starsze wersje Engine go nie mają: zanim pokażesz łącze, sprawdź, czy `openCharacter` istnieje.

Od #9191 parametr `tab` przyjmuje też identyfikator sekcji w zakładce: `character-sheet`, `image-instructions`, `sprites` lub `gallery`. Wszystkie są w zakładce **Images** (obrazy). `sprites` i `gallery` były wcześniej zakładkami, więc stare linki nadal działają. Instrukcje do selfie postaci (`conversationImageInstructions`) przeniesiono z `convo` do `image-instructions`. Wersje Engine sprzed #9191 nie znają tego identyfikatora i otwierają edytor na początku formularza.

```ts
if (typeof props.openCharacter === "function") props.openCharacter(characterId, { tab: "image-instructions" });
```

### Capability API 1.66: sceny z wątków pakietów

Scena roleplay zwykle odgałęzia się od czatu Conversation (`/scene`). Pakiet z nowym uprawnieniem `scenes` może zamiast tego pozwolić, by punktem wyjścia były jego własne wątki, na przykład wątek wiadomości prywatnych. Scena jest zwykłym czatem sceny: ma tego samego planistę, to samo okno preferencji promptu, te same instrukcje sceny, przyciski End scene, Discard i Convert oraz te same wspomnienia postaci po zakończeniu. Pakiet odpowiada za stronę wątku: za to, co czyta planista, za blokadę na czas trwania sceny i za to, co dzieje się z podsumowaniem.

```ts
export async function activate({ api }) {
  api.registerSceneOrigin({
    // Planning context, or null when the thread no longer exists.
    getContext: async (threadId) => ({
      characterIds: [creatorCharacterId],
      personaId,
      connectionId: null, // the Engine's default connection
      transcript: [{ speaker: "Mina", content: "Come to my shoot tonight?" }],
      notes: "Stage persona, limits and anything else the scene writer must respect.",
    }),
    // Lock the thread. Return false when it already has an active scene.
    claim: async (threadId, { sceneChatId, characterIds }) => lockThread(threadId, sceneChatId),
    // Unlock and receive the outcome.
    release: async (threadId, end) => {
      if (!(await holdsLock(threadId, end.sceneChatId))) return;
      if (end.kind === "concluded") await saveRecap(threadId, end.summary);
      await unlockThread(threadId);
    },
  });
}
```

Widok w przeglądarce (`home-browser-tab`) dostaje te właściwości:

- `startScene({ originId, prompt?, planHint?, plan?, data?, initiatorCharacterId?, initiatorName? })` otwiera okno preferencji promptu sceny, planuje i tworzy scenę, a potem otwiera jej czat. Przekaż `plan` (obiekt `SceneFullPlan`: nazwa, opis, ukryty scenariusz, pierwsza wiadomość, prompt systemowy sceny, klasyfikacja treści, historia relacji, wskazówki dotyczące udziału, tło, obsada), żeby samodzielnie napisać scenę; okno i planista Engine są wtedy pomijane, a scena powstaje dokładnie według planu. Zwraca `{ chatId }` albo `null`, gdy użytkownik anuluje lub tworzenie się nie powiedzie (użytkownik widzi powód). Funkcja pomocnicza zawsze używa identyfikatora własnego pakietu. To udogodnienie, a nie granica bezpieczeństwa: trasy scen przyjmują identyfikator dowolnego pakietu, więc `getContext` musi zwracać tylko to, co gracz i tak może zobaczyć w tym wątku.
- `openChat(chatId)` przechodzi do czatu, na przykład dla przycisku "Go to scene" w zablokowanym wątku.
- `focusSceneOriginId` to wątek, który trzeba pokazać, gdy użytkownik wraca ze sceny (Back, End scene, Discard). Po jego pokazaniu wywołaj `onFocusSceneOriginHandled()`.

Ważne reguły:

- `data` to własne ustawienia tej sceny: zwykły obiekt JSON o długości najwyżej 4 000 znaków. Engine przechowuje go razem ze sceną i przekazuje do `claim(originId, { sceneChatId, characterIds, data })` oraz do `release` jako `end.data`, więc każda scena może zdecydować sama: `claim` może dopuścić scenę bez blokady (zwróć `true` i niczego nie zapisuj), a `release` może odblokować wątek bez przejmowania podsumowania albo przejąć je w zakresie, o który prosiła scena.
- Wymagane jest tylko `getContext`. Pakiet, który chce jedynie uruchamiać sceny, pomija `claim` i `release`: nic nie jest blokowane, z tego samego punktu wyjścia może działać dowolnie wiele scen, a po ich zakończeniu nic nie jest przekazywane (**Back** nadal wraca do pakietu). Pomiń tylko `release`, żeby blokować bez poznawania wyniku, albo tylko `claim`, żeby poznawać wyniki bez blokady.
- Jeden dostawca na pakiet; ponowna rejestracja go zastępuje, a dezaktywacja usuwa.
- `characterIds` muszą być postaciami Engine; nieznane identyfikatory są pomijane, a kontekst bez żadnej znanej postaci jest odrzucany. Nieznane `personaId` jest traktowane jak brak persony. `notes` trafia do planisty, a razem z zapisem rozmowy także do autora sceny jako ukryty kontekst. Nie ma stałego limitu długości i jest skracane tylko wtedy, gdy nie mieści się w oknie kontekstu modelu.
- `claim` działa po utworzeniu czatu sceny. `false` odrzuca go z kodem 409; wyjątek odrzuca go z kodem 503. `getContext`, `claim` i `release` mają po 8 sekund: spóźnione `getContext` lub `claim` liczy się jako błąd (503, czat sceny zostaje usunięty), a spóźnione `release` jest zapisywane w dzienniku i pomijane.
- `release` dostaje `concluded` (z `summary`, `description`, `scenario`, `rating` i obsadą), `abandoned`, `deleted` albo `converted`. Musi być idempotentne i musi ignorować scenę, która nie trzyma blokady. Zwolnienie, które rzuci wyjątek albo nadejdzie, gdy pakiet jest nieaktywny, jest zapisywane w dzienniku i pomijane: czat sceny i tak pozostaje zakończony, więc nieaktualną blokadę uzgodnij, czytając czat sceny z uprawnieniem `chat-read`. Jego metadane mają `sceneStatus`, a zakończona scena ma też `sceneSummary`.
- Engine niczego nie zapisuje do czatu Conversation, gdy punktem wyjścia jest pakiet. Wspomnienia postaci są zapisywane przy zakończeniu dokładnie tak jak w scenie z czatu Conversation.

Uprawnienie `scenes` jest odrzucane w manifeście, który deklaruje `capabilityApi` starsze niż 1.66.

<a id="capability-api-1376-home-browser-fullscreen"></a>

### Capability API 1.376: pełny ekran przeglądarki Home

Widok `home-browser-tab` otrzymuje `capabilityProps.browserFullscreen`:

- `active`: czy pakiet zajmuje obecnie cały obszar treści przeglądarki Home.
- `setActive(boolean)`: włącza lub wyłącza pełny ekran dla tego aktywnego pakietu.
- `enterLabel` i `exitLabel`: zlokalizowane etykiety dostępności przełącznika.

To pełny ekran wewnątrz aplikacji: karty, pasek adresu i zakładki Home są ukryte, a górny pasek silnika pozostaje dostępny. Nie wywołuje to przeglądarkowego Fullscreen API ani nie wymaga obsługi pełnego ekranu przez przeglądarkę. Stan jest tymczasowy i resetuje się po opuszczeniu pakietu lub Home. Na każdym ekranie pakietu zapewnij przycisk wyjścia i odzwierciedlaj `active` przez `aria-pressed`. Zmiany właściwości muszą aktualizować przycisk bez zastępowania niedokończonych formularzy. Pakiety zależne od tej kontrolki deklarują Capability API 1.376 lub nowsze; starsze pakiety mogą zachować dotychczasowy układ.

<a id="capability-api-1814-cache-the-stable-part-of-a-package-prompt"></a>

### Capability API 1.814: zapisywanie stałej części promptu pakietu w pamięci podręcznej

Pakiet, który pisze tekst przez `api.runtime.languageModels`, może oznaczyć, gdzie kończy się ta część jego promptu, która przy każdym wywołaniu jest taka sama: ustaw `cacheBreakpoint: true` w wiadomości przekazywanej do `chatComplete`. Prompt aż do tej wiadomości włącznie trafia do pamięci podręcznej, więc późniejsze wywołania, które zaczynają się od tego samego tekstu, płacą za niego mniej. Na początku umieść instrukcje, karty postaci i dotychczasowy przebieg opowieści, utrzymuj je bajt w bajt takie same między wywołaniami, a to, co się zmienia, umieść po oznaczonej wiadomości.

Wywołanie stosuje się do ustawienia **Enable prompt caching** (włączenie zapisywania promptu w pamięci podręcznej) w swoim połączeniu, tak jak każde inne wywołanie w tym połączeniu (1.840). Gdy jest ono wyłączone, silnik nie prosi o zapisywanie w pamięci podręcznej i ignoruje znacznik, choć dostawcy, którzy samodzielnie zapisują prompt w pamięci podręcznej, w tym Claude (Subscription), nadal to robią. Gdy jest włączone:

- Anthropic: silnik ustawia granicę pamięci podręcznej na każdej oznaczonej wiadomości, także na wiadomościach systemowych, i nie dodaje żadnej własnej. Wywołanie bez oznaczonej wiadomości jest zapisywane w pamięci podręcznej tam, gdzie robi to połączenie: na ostatniej wiadomości systemowej i na wiadomości wskazanej przez **Cache depth** (głębokość pamięci podręcznej). Prompt pozostaje w pamięci podręcznej 5 minut albo 1 godzinę (zobacz 1.815). Zapis do pamięci podręcznej kosztuje jednorazowo więcej niż cena tokenów wejściowych, a odczyt kosztuje ułamek tej ceny; dokładne stawki zależą od modelu, więc zajrzyj do cennika modeli Anthropic. Usługa Anthropic przyjmuje najwyżej cztery granice: przy większej liczbie oznaczonych wiadomości liczą się cztery ostatnie. Oznaczona wiadomość bez tekstu oznacza zamiast siebie wiadomość poprzednią. Prefiks krótszy niż minimum modelu nie trafia do pamięci podręcznej i kosztuje tyle co zwykle.
- Usługi OpenAI, Gemini, xAI i DeepSeek samodzielnie zapisują identyczne prefiksy w pamięci podręcznej: znacznik niczego nie zmienia.
- Usługa OpenRouter nie obsługuje znacznika: wywołanie jest zapisywane w pamięci podręcznej tam, gdzie robi to połączenie. Własne endpointy zgodne z OpenAI go ignorują.
- Claude (Subscription): Agent SDK samodzielnie zapisuje prompt w pamięci podręcznej, a znacznik nie jest wysyłany.

`usage` podaje `cachedPromptTokens` (odczytane z pamięci podręcznej) i `cacheWritePromptTokens` (zapisane do niej), gdy dostawca je zgłasza. `promptTokens` jest nadal liczone tak, jak liczy je dostawca. W usługach Anthropic i Claude (Subscription) obejmuje tylko dane wejściowe, których ani nie odczytano z pamięci podręcznej, ani do niej nie zapisano, więc cały prompt to `promptTokens + cachedPromptTokens + cacheWritePromptTokens`, a gdy prompt wywołania trafi do pamięci podręcznej, `promptTokens` spada do samej końcówki spoza pamięci podręcznej. Trasy zgodne z OpenAI (łącznie z usługą OpenRouter) i Gemini już wliczają tokeny z pamięci podręcznej do `promptTokens`, więc ponowne ich dodanie policzy je dwa razy.

Starsze wersje silnika ignorują to pole, więc pakiet może je zawsze ustawiać. Zadeklaruj wersję 1.814, gdy pakiet polega na zapisywaniu w pamięci podręcznej albo na danych o użyciu pamięci podręcznej.

```ts
const model = await api.runtime.languageModels.resolveForRequest({ connectionId });
const result = await model.chatComplete([
  // Marking the instructions too keeps them read from the cache when the story so far changes.
  { role: "system", content: instructions, cacheBreakpoint: true },
  { role: "system", content: storySoFar, cacheBreakpoint: true },
  { role: "user", content: nextTurn },
]);
const cacheRead = result.usage?.cachedPromptTokens ?? 0;
```

<a id="capability-api-1815-choose-how-long-a-package-prompt-stays-cached"></a>

### Capability API 1.815: wybór, jak długo prompt pakietu pozostaje w pamięci podręcznej

`chatComplete` przyjmuje `cacheTtl: "5m" | "1h"`: jak długo prompt wywołania pozostaje w pamięci podręcznej w usłudze Anthropic i przy modelach Claude używanych przez usługę OpenRouter. Gdy w połączeniu jest włączone ustawienie **Extended token caching (1 hour)** (wydłużona pamięć podręczna tokenów na godzinę), prompt pozostaje w pamięci podręcznej godzinę bez względu na to, o co prosi wywołanie (1.840). Gdy jest wyłączone, `"1h"` prosi o godzinę, a `"5m"` albo pominięcie opcji daje 5 minut. Poproś o `"1h"`, gdy ten sam prefiks wraca w odstępach dłuższych niż pięć minut, na przykład kontekst opowieści, którego każda scena używa ponownie, gdy gracz czyta. Zapis do pamięci podręcznej na godzinę kosztuje więcej niż zapis na 5 minut, więc opłaca się tylko wtedy, gdy prefiks zostanie ponownie odczytany w ciągu tej godziny.

W połączeniu z wyłączonym ustawieniem **Enable prompt caching** opcja niczego nie zmienia, bo nic nie trafia do pamięci podręcznej. Dostawcy, którzy samodzielnie zapisują prompt w pamięci podręcznej (OpenAI, Gemini, xAI, DeepSeek), ją ignorują. Claude (Subscription) zapisuje prompt w pamięci podręcznej niezależnie od tego ustawienia: `"1h"` albo godzinna pamięć podręczna ustawiona w połączeniu prosi Agent SDK o godzinę, `"5m"` prosi o 5 minut, a bez `cacheTtl` obowiązuje domyślny czas, który Claude stosuje dla danego konta, tak jak w czatach korzystających z połączenia Claude (Subscription).

Starsze wersje silnika ignorują tę opcję, więc pakiet może ją zawsze przekazywać. Zadeklaruj wersję 1.815, gdy pakiet na niej polega.

<a id="capability-api-1851-help-icon"></a>

### Capability API 1.851: ikona pomocy

`__MARINARA_HOST__.components.HelpTooltip` to wspólna ikona pomocy `?` silnika: przekaż `text` (oraz opcjonalnie `label`, `ariaLabel`, `side`, `wide` albo `icon: "info"`). Pokazuje się po najechaniu kursorem lub stuknięciu, a otwarcie jednej zamyka wszystkie pozostałe. Wykrywaj ją przed użyciem; nie wymaga żadnego uprawnienia.

### Capability API 1.859: menu kontekstowe otwierane prawym przyciskiem myszy

`__MARINARA_HOST__.components.ContextMenu` to wspólne menu silnika otwierane prawym przyciskiem myszy i zakotwiczone w punkcie: przekaż `x`, `y`, `items` (każdy element ma postać `{ label, onSelect, icon?, disabled?, destructive?, hint?, checked?, toggle?, dividerBefore? }`) i `onClose`, a opcjonalnie także `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside` lub `targetDocument` dla odłączonych okien. Sprawdź dostępność komponentu przed użyciem; nie wymaga żadnego uprawnienia.

<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>

### Capability API 1.850: rozmieszczanie i grupowanie lorebooków w czasie działania

`api.registerLorebookProvider(handler, { timeoutMs })` pozwala pakietowi zwracać wpisy lorebooka do rozmieszczenia przez silnik. Argument opcji jest opcjonalny. Wymaga uprawnień `prompt-context` i `chat-read` (funkcja obsługi dostaje treść wiadomości w `scanMessages`) oraz przejęcia przez `registerLorebookClaims` dla bieżącego czatu. Wykrywaj tę opcjonalną metodę przed użyciem albo zadeklaruj Capability API 1.850, gdy pakiet jej wymaga. Rejestracja zwraca funkcję czyszczącą; dezaktywacja usuwa dostawcę i odrzuca rejestracje z zakończonej aktywacji.

Funkcja obsługi otrzymuje `(request, context)` i zwraca `{ entries, handledLorebookIds?, diagnostics? }`. Obiekt `request` zawiera `chatId`, `chatMeta`, `characterIds`, `personaId`, `activeLorebookIds`, `excludedLorebookIds`, `scanMessages`, `presetOutletNames`, `previewOnly` oraz `generationTriggers`. Wykluczenia obejmują tu wykluczenia użytkownika i hosta, bez przejęć pakietów. `presetOutletNames` wymienia unikatowe, przycięte z białych znaków nazwy z makr `{{outlet::name}}` we włączonych sekcjach presetu; wyłączone sekcje i grupy są pomijane. Wielkość liter w nazwach ma znaczenie. `context` identyfikuje pakiet oraz jego wersję i niesie kontekst możliwości wywołującego. Każdy dostawca otrzymuje własną kopię `request`, łącznie z tablicami i `chatMeta`, więc zmiana tego obiektu nie wpływa ani na skanowanie silnika, ani na innego dostawcę; listy przejęć i pozostały stan skanowania hosta nie są jego częścią. `request.mode` jest miarodajnym trybem czatu, ważniejszym niż `chatMeta.chatMode` i `chatMeta.mode`. `regenerateMessageId` wskazuje wiadomość zastępowaną przez swipe i zawsze ma wartość `null` (nigdy `undefined`), gdy takiej nie ma: przy nowej odpowiedzi albo przy skanowaniu bez żadnej odpowiedzi, takim jak podgląd w edytorze presetów. `currentLocation` ma wartość null bez mapy należącej do bieżącego trybu; w przeciwnym razie zawiera `{ locationId, path, lorebookEntryIds }` z rozstrzygniętej lokalizacji agenta World Maps. Podglądy uruchamiają tego samego dostawcę z `previewOnly: true`; funkcja obsługi powinna zwrócić swoje wybory bez zapisywania stanu. Dostawcy nie uruchamiają się w hostowanych pokojach gry wieloosobowej ani dla dokładnych list wpisów wybranych przez gracza. Funkcja Peek prompt w czacie w trybie Conversation nie uruchamia dostawców lorebooków (nie przekazuje skanowania dostawców), więc lore od dostawcy pojawia się przy generowaniu, ale nie tam.

Każdy wkład wymaga `lorebookId`, które musi być przejęte przez zwracający je pakiet. Silnik zapisuje ostrzeżenie i odrzuca nieprzejęte wkłady. Gdy podano `entryId`, silnik odnajduje włączony zapisany wpis i sprawdza, czy należy do tego lorebooka. Wyłączone lorebooki, wpisy i nadrzędne foldery, wykluczeni agenci źródłowi oraz wykluczenia użytkownika nadal mają pierwszeństwo. Bez `entryId` przekaż `content`; `id` i `name` są opcjonalne, a silnik umieszcza identyfikator wpisu wstawianego bezpośrednio w przestrzeni nazw pakietu. Wkłady wstawiane bezpośrednio wymagają również istniejącego, włączonego i przejętego lorebooka oraz respektują wykluczenia użytkownika i źródła. Wszystkie wkłady respektują zakres czatu lorebooka. Zapisane wpisy z brakującymi lub nieaktywnymi swipe'ami wiadomości źródłowej są wykluczane.

| Pole wpisu | Zachowanie |
| --- | --- |
| `content` | Nadpisuje surowy szablon wpisu wstawianego bezpośrednio lub zapisanego. Pominięcie używa zapisanej treści. Silnik rozwija dołączenia i rozwiązuje makra przed rozmieszczeniem. |
| `position` | `before`, `after`, `depth` lub `outlet`. Domyślnie używa zapisanej pozycji albo `before` dla wpisów wstawianych bezpośrednio. |
| `depth`, `role` | Domyślnie używa zapisanych wartości albo głębokości `4` i roli `system`. Role to `system`, `user` i `assistant`. |
| `outletName` | Nazwany docelowy outlet. Domyślnie używa zapisanej nazwy. Nienazwany outlet nie ma miejsca wstrzyknięcia. |
| `order` | Przeplata się z natywnymi wpisami w tym samym miejscu; domyślnie używa zapisanej kolejności albo `100`. |
| `groupTag` | Sąsiadujące widoczne wpisy dzielące przycięty, niepusty tag dostają jedno opakowanie w formacie `xml`, `markdown` lub `none` presetu. Każde miejsce Before, After i każdy nazwany outlet grupuje się osobno; grupy dla głębokości wymagają też równej głębokości i roli. Pusta treść po rozwinięciu makr jest odrzucana, więc puste grupy niczego nie emitują. |
| `score`, `source` | Opcjonalne metadane aktywacji zachowywane w wynikach skanowania. |

Wpisy dostawców są deduplikowane po identyfikatorze wpisu, z pierwszeństwem rozmieszczenia od dostawcy, i zachowują zapisane obrazy. Zapisane wpisy zawierające wyłącznie obrazy pozostają aktywne, gdy rozstrzygnięty tekst jest pusty. Zapisane wpisy dostawców korzystają z tymczasowych nadpisań ephemeral na poziomie czatu i zużywają jedną aktywację przy włączeniu do prawdziwej tury; podglądy pozostawiają liczniki bez zmian. Wpisy wstawiane bezpośrednio nie mają utrwalonego odliczania. Dostawcy nie przesuwają natywnych stanów sticky, cooldown ani delay i zachowują dotychczasowy stan wpisów w obsługiwanych przez siebie lorebookach. Wpisy dostawców nie liczą się do limitu tokenów lorebooka silnika: pakiet sam je wybrał i sam rozlicza swój budżet wyszukiwania.

Dostawcy dzielą domyślny dwusekundowy limit czasu kontekstu promptu. Parametr `timeoutMs` przy rejestracji może go wydłużyć do 5 s; jawny limit czasu wywołującego ma pierwszeństwo, w tych samych granicach. Wyjątek, przekroczenie czasu, nieprawidłowa wartość `entries` niebędąca tablicą albo zwolnienie lub zastąpienie dostawcy przed jego koleją bądź w trakcie działania jego funkcji obsługi (nieaktualny wynik jest odrzucany) przywraca do natywnego skanowania tylko lorebooki przejęte przez ten pakiet. Dostawcy obsługują przejęcia wykluczone przez samo skanowanie; funkcja rozstrzygająca przejęcia nie jest wywoływana ponownie. Jedyny wyjątek od oddania do natywnego skanowania: lorebook przejęty także przez pakiet bez dostawcy pozostaje przy autorze wkładu kontekstu promptu tego pakietu (i przy jego awaryjnym ponownym skanowaniu przejętych lorebooków w razie błędu), więc zawodzący dostawca nie umieszcza go w prompcie po raz drugi. Podgląd w edytorze presetów nie uruchamia ani autorów wkładów, ani ścieżki awaryjnej, więc wybiera przejęcia pakietów mających dostawcę raz – zarówno do wykluczenia, jak i do wywołania: lorebooki przejęte przez pakiet bez dostawcy zostają w jego natywnym skanowaniu, dostawca zarejestrowany po tym wyborze nie jest uruchamiany w tym skanowaniu, a zwolniony po nim oddaje swoje lorebooki z powrotem. Wykluczenia użytkownika i hosta pozostają w mocy. Udany wynik `{ entries: [] }` obsługuje przejęte lorebooki bez awaryjnego skanowania. `handledLorebookIds` domyślnie obejmuje wszystkie przejęcia pakietu; jawny podzbiór pozostawia pozostałe przejęte lorebooki natywnemu skanowaniu. Autorzy wkładów kontekstu promptu z API 1.849 zachowują dotychczasowe ponowne skanowanie przejętych lorebooków.

<a id="capability-api-1849-lorebook-management-for-packages"></a>

### Capability API 1.849: zarządzanie lorebookami dla pakietów

Dla pakietów, które same zarządzają lorebookami, takich jak Lorebook Manager: jego graf, wyszukiwanie i aktualizacja po turze.

**Odczyty i zapisy wpisów** w `api.runtime.resources` (wszystkie opcjonalne, więc wykrywaj je przed użyciem):

- `listLorebookSummaries(lorebookIds?)` zwraca lorebooki z ich wpisami w postaci podsumowań: `name`, `description`, `tag`, `keys`, `secondaryKeys`, `enabled`, `constant`, `locked`, `relationships` i `updatedAt`, bez treści. Używaj jej do trasowania, grafów i taniego przebiegu modelu nad wieloma wpisami.
- `createLorebookEntry(lorebookId, entry)` tworzy jeden wpis i go zwraca, łącznie z identyfikatorem.
- `updateLorebookEntry(entryId, patch)` zmienia tylko pola wskazane w aktualizacji i zwraca wpis albo `null` dla nieznanego identyfikatora. Zablokowany wpis jest odrzucany, chyba że aktualizacja wyłącznie go odblokowuje.
- Oba zapisy są sprawdzane przez schemat edytora lorebooków (nieprawidłowe pole rzuca wyjątek, a nieznane jest pomijane) i utrzymują osadzony lorebook postaci w synchronizacji, tak jak własne zapisy edytora.

**Przejęcia lorebooków.** `api.registerLorebookClaims(resolver)` wymaga uprawnienia `prompt-context`. Przy każdym skanowaniu silnik wywołuje `resolver({ chatId, chatMode, chatMeta })`, a zwrócone identyfikatory lorebooków są pomijane przez własne skanowanie silnika w tym czacie. Przejęty lorebook wypada ze skanowania niezależnie od tego, jak został podpięty (czat, postać, persona czy globalnie), i tak samo dzieje się z jego wpisami `current_location` z agenta World Maps. Używaj tego mechanizmu, gdy pakiet sam wstrzykuje te lorebooki przez własnego autora wkładu kontekstu promptu, żeby nie trafiły do promptu dwa razy.

- Funkcja rozstrzygająca musi być synchroniczna i szybka, więc odpowiadaj na podstawie stanu, który pakiet trzyma w pamięci (na przykład jego powiązań czatów). Funkcja rozstrzygająca, która rzuci wyjątek albo zwróci obietnicę, nie przejmuje niczego.
- Do czatu nic nie jest zapisywane. Przejęcia kończą się po wyłączeniu lub odinstalowaniu pakietu i nie obowiązują w hostowanych pokojach gry wieloosobowej, gdzie kontekst pakietu się nie uruchamia.
- Przejęcia działają w skanowaniach budujących prompt (generowanie, funkcja Peek prompt czatu, ponowne próby, skanowanie testowe lorebooka) oraz w kontekście lorebooków, który czytają tam agenci. Własny podgląd w edytorze presetów buduje prompt bezpośrednio i nie uruchamia kontekstu pakietu, więc pozostawia przejęte lorebooki w swoim natywnym skanowaniu. Wyjątkiem jest czat w trybie Roleplay z włączoną funkcją Advanced memory: jego podgląd przechodzi przez próbny przebieg, który uruchamia kontekst pakietu i stosuje przejęcia. Przejęcia nie ukrywają lorebooka przed sprawdzaniem przynależności, makrem `{{include::}}`, wyzwalaczami lorebooka dla agentów ani wpisami wybranymi jawnie przez użytkownika (konfiguracja trybu Game, wybory lore w trybie Game).
- Skanowanie uruchamia się przed autorami wkładów, więc przejęty lorebook wstrzykuje wyłącznie pakiet. Jeśli jego autor wkładu rzuci wyjątek, przekroczy limit czasu albo nie będzie zarejestrowany w chwili wykonania tury, silnik ponownie skanuje przejęte lorebooki tego pakietu tak, jak zrobiłby to bez przejęcia (słowa kluczowe, stałe wpisy, wpisy bieżącej lokalizacji; bez embeddingów i stwierdzeń decyzyjnych), w ramach tego, co skanowanie tury pozostawiło z limitu tokenów lorebooka, i umieszcza wynik tam, gdzie trafiłby tekst pakietu, aby żadne lore nie zginęło. Lorebook dostarczony w tej turze przez inny przejmujący pakiet nie jest skanowany ponownie, podobnie jak lorebook objęty w tym skanowaniu przez dostawcę lorebooków z API 1.850 (rozmieszczony przez niego albo oddany z powrotem do natywnego skanowania). Przywrócone wpisy liczą się jako należące do tej tury: tura w grupie w trybie Individual nadal odrzuca wpisy ograniczone do innej postaci, a ich obrazy są dołączane. Jedyny wyjątek: czat grupowy w trybie Individual, który skanuje lorebooki osobno dla każdego odpowiadającego, nie dostaje w tej turze ponownego skanowania. Mimo to zwracaj własny wynik lokalny, gdy zawiedzie opcjonalne wywołanie modelu: ścieżka awaryjna to siatka bezpieczeństwa, a nie główny plan.
- Sekcja Lorebooks czatu pokazuje napis "Handled by <package name>" na przejętym lorebooku. `GET /api/chats/:id/lorebook-claims` zwraca `{ claims: [{ packageId, packageName, lorebookIds }] }`.

**Dłuższy limit czasu autora wkładu.** `api.registerPromptContext(contributor, { timeoutMs })` może poprosić o limit czasu między domyślnymi 2 s a 5 s dla autora wkładu wykonującego jedno wywołanie modelu na swoich kandydatach. Każda sekunda opóźnia odpowiedź, więc zwracaj wynik lokalny jako zapasowy, gdy wywołanie trwa długo, i proś tylko o tyle czasu, ile naprawdę trzeba.

**EntityRef.** Klucze w `LorebookEntry.relationships` to gołe identyfikatory wpisów albo typowane odwołania `<kind>:<id>` do innych obiektów: `char:`, `persona:`, `book:`, `loc:`, `npc:`, `item:`, `itemdef:`, `lore:`. `@marinara-engine/shared` eksportuje `parseEntityRef`, `formatEntityRef`, `toRelationshipKey` (zapisuje wpisy w postaci gołej, a całą resztę w postaci typowanej; identyfikator wpisu, który odczytałby się jako coś innego, na przykład `loc:5` albo `lore:abc`, zachowuje jawny prefiks `lore:`) oraz `remapEntryRelationships`. Powielanie lorebooka przemapowuje powiązania między jego własnymi wpisami i zachowuje wszystkie pozostałe. Przed 1.849 gubiło powiązania z kartami, personami i innymi lorebookami.

<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>

### Capability API 1.848: selektory hosta, pływające okno i bezpośrednie linki do edytorów

`__MARINARA_HOST__.components` dodaje wspólne przeszukiwalne selektory (`CharacterSelect`, `LorebookPickerField`, `LorebookListField`, `LorebookPickerWindow`, `PickerField`, `PickerListField`, `PickerListWindow`) oraz `FloatingWindow`. Pakiety renderowane w widoku szczegółów agenta otrzymują też `onOpenCharacter(characterId)` i `onOpenPersona(personaId)` obok `onOpenLorebook(lorebookId, entryId?)`, gdzie przekazanie `entryId` przechodzi od razu do wskazanego wpisu lorebooka i go rozwija. Nie wymaga żadnego uprawnienia.

<a id="capability-api-1847-switched-off-lorebook-folders"></a>

### Capability API 1.847: wyłączone foldery lorebooka

Każdy rekord zwracany przez `runtime.resources.listLorebooks()` zawiera pole `disabledFolderIds`: identyfikatory wyłączonych folderów oraz wszystkich folderów znajdujących się w jednym z nich. Podczas gry pomijany jest każdy wpis, którego `folderId` znajduje się na tej liście, niezależnie od własnej wartości `enabled` wpisu, więc pakiet budujący prompty z wpisów lorebooka również powinien go pomijać. Starsze wersje silnika pomijają to pole: traktuj brak listy tak, jakby żaden folder nie był wyłączony, albo zadeklaruj wersję 1.847.

```ts
const books = await api.runtime.resources.listLorebooks(ids);
for (const book of books) {
  const off = new Set(book.disabledFolderIds ?? []);
  const entries = book.entries.filter((entry) => !off.has((entry as { folderId?: string | null }).folderId ?? ""));
}
```

<a id="capability-api-1853-add-and-change-wardrobe-items"></a>

### Capability API 1.853: dodawanie i zmienianie elementów garderoby

Pakiety mogą dodać strój lub formę do karty postaci lub persony oraz zmienić pojedynczy element. Obie operacje wymagają `character-write`, są kolejkowane razem z zapisami tej karty z edytora i nie wymagają wersji karty. Starsze wersje silnika nie udostępniają tych metod, więc sprawdź ich dostępność. Nie można usuwać elementów, bo czaty przechowują ich identyfikatory.

- `wardrobe.addItem(ownerId, { name, kind, summary?, description?, tags?, triggerTags?, default? })` dodaje element na końcu listy i zwraca go w formacie `list` z nowym identyfikatorem. Wartość `kind` to `"outfit"` lub `"form"`.
- `wardrobe.updateItem(ownerId, itemId, changes)` zmienia podane pola i zwraca element. Wartość `null` czyści `summary`, `description`, `tags` lub `triggerTags`. Identyfikator się nie zmienia, a `itemId` musi być identyfikatorem elementu.
- W `list` pojawia się też `summary`: jednowierszowy opis, który Character Tracker i Persona Stats widzą podczas wybierania strojów. Gdy go brak, pole jest puste, a agenci czytają początek `description`. Opis jest skracany do 120 znaków.
- `default: true` (tylko stroje) ustawia element jako strój domyślny w miejsce innego. `false` usuwa to ustawienie. Wpisy `triggerTags`, których nie ma w `tags`, są odrzucane, tak jak w `setTags`.
- Metody nie zapisują obrazów ani folderów sprite'ów. Pola elementu niedostępne dla pakietów oraz elementy, których wywołanie nie obejmuje, pozostają bez zmian.
- Obie metody zgłaszają błąd, gdy właściciel lub element nie istnieje, pole jest nieznane lub ma nieprawidłowy format, brakuje nazwy lub rodzaju (`addItem`), forma jest oznaczona jako domyślna lub garderoba jest pełna. Wtedy nic się nie zapisuje.

### Capability API 1.846: otwieranie przewodników pakietu ze strony agenta

Każdy widok szczegółów zainstalowanego pakietu (`view="detail"`) otrzymuje `onOpenDocs?: (guideId?: string) => void` w `capabilityProps`. Wywołaj `onOpenDocs()`, aby otworzyć okno dokumentacji pakietu na stronie przeglądu, albo przekaż zarejestrowany identyfikator tematu (na przykład `onOpenDocs("setup")`), aby otworzyć go bezpośrednio. Brakujący lub nieprawidłowy identyfikator kieruje do `"overview"`. Starsze wersje Engine pozostawiają `onOpenDocs` niezdefiniowane, więc przed wywołaniem sprawdź `props.onOpenDocs?.(...)` albo zadeklaruj `1.846`.

Pakiety używające `"header": "engine"` automatycznie pokazują też w nagłówku przycisk silnika **Przeczytaj, jak działa ten agent** z ikoną książki, obok **Zarządzaj pakietem**.

### Capability API 1.845: formy i domyślny strój, słowa kluczowe form

- Gdy postać używa formy Form, której opis zastępuje Appearance, domyślny strój karty jest zdejmowany. `wardrobe.active(ownerId, { chatId })` zwraca wtedy `outfit: null` bez `outfitIsDefault`, chyba że czat wybrał strój do nałożenia na formę. Forma bez opisu zachowuje domyślny strój. Wybranie domyślnego stroju tam, gdzie i tak byłby używany, zgłasza `outfitIsDefault: true`.
- Formy też przyjmują tagi będące słowami kluczowymi: `wardrobe.list` podaje ich `triggerTags`, a `wardrobe.setTags` je zachowuje. Starsze wersje Engine pomijają słowa kluczowe form.

### Capability API 1.844: gracz czatu

Graczem czatu może być karta z Personas albo karta odgrywana z Characters, a karta może przechodzić między obiema bibliotekami bez opuszczania czatów. `getChat` i `listChats` podają teraz dla każdego czatu `player`: `id` karty i `library`, w której jest obecnie, albo `null`, gdy czat nie ma gracza lub jego karta już nie istnieje.

`personaId` pozostaje zapisanym polem Personas. Jest puste, gdy użytkownik gra kartą z Characters, i nadal zawiera identyfikator persony po przeniesieniu jej do Characters, więc odczytuj `player`, żeby ustalić, kim gra użytkownik. Starsze wersje Engine pomijają `player`; tylko przy braku tego pola korzystaj awaryjnie z `personaId`.

```ts
const chat = await api.runtime.persistence.getChat(chatId);
const playerId = chat?.player !== undefined ? (chat.player?.id ?? null) : (chat?.personaId ?? null);
```

### Capability API 1.843: tagi będące słowami kluczowymi

Tagi stroju mogą działać jako słowa kluczowe (formy też, od 1.845). Gdy jedna z dwóch ostatnich wiadomości wymienia słowo kluczowe (cały wyraz, bez względu na wielkość liter), `<current_wardrobe>` przypomina narratorowi, że właściciel ma ten strój lub formę, najwyżej trzy na osobę i turę. Same tagi nigdy nie są wysyłane do modelu.

- `wardrobe.list(ownerId)` podaje dla każdego elementu `triggerTags`: tagi będące słowami kluczowymi, podzbiór `tags`, pusty, gdy ich nie ma (i przy formach przed 1.845). Starsze wersje Engine pomijają to pole.
- `wardrobe.setTags(ownerId, itemId, tags, { triggerTags })` ustala, które tagi są słowami kluczowymi. Elementy nieobecne w `tags` są pomijane. Formy przyjmują je od 1.845. Bez `triggerTags` zapisane słowa kluczowe pozostają tam, gdzie nadal jest ich tag, więc usunięcie tagu usuwa jego słowo kluczowe. Wywołanie nadal zwraca tagi w zapisanej formie; słowa kluczowe odczytuj przez `list`. Starsze wersje Engine ignorują opcje.

```ts
const { wardrobe } = context.api.runtime;
// Make "party" bring up the club outfit when the chat mentions it.
await wardrobe?.setTags(villagerId, "club", ["party", "night"], { triggerTags: ["party"] });
```

### Capability API 1.842: domyślny strój

Karta może oznaczyć jeden strój jako domyślny: używany w czacie, dopóki nie wybrano stroju. Działa jak wybrany strój w prompcie, obrazach i sprite'ach, ale nie dodaje przypomnienia po historii.

- `wardrobe.list(ownerId)` oznacza ten element przez `default: true`. Pozostałe elementy i starsze wersje Engine pomijają to pole.
- `wardrobe.active(ownerId, { chatId })` zwraca domyślny strój jako `outfit`, gdy czat nie wybrał innego, z `outfitIsDefault: true`. Gdy czat zdjął strój, także domyślny, `outfit` ma wartość `null`, a `outfitOff: true`.
- `wardrobe.setActive(ownerId, { chatId, outfitId: null })` czyści wybór, co przywraca domyślny strój. `setActive(ownerId, { chatId, outfitOff: true })` zdejmuje strój, także domyślny. Przekazanie jednocześnie `outfitOff` i `outfitId` zgłasza błąd. Starsze wersje Engine ignorują `outfitOff`, więc najpierw sprawdź `capabilityApi`, gdy ma to znaczenie.

```ts
const { wardrobe } = context.api.runtime;
const now = await wardrobe?.active(villagerId, { chatId });
// Swimming: take everything off, even the usual clothes, until the scene puts something on.
if (now?.outfit) await wardrobe?.setActive(villagerId, { chatId, outfitOff: true });
```

### Capability API 1.841: tagi garderoby

Elementy garderoby mogą mieć tagi, na przykład `date`, `formal` lub `sportswear`. Użytkownicy dodają je w edytorze karty do oznaczania strojów. Tagi nigdy nie są wysyłane do modelu, więc pakiet może wybierać lub sortować stroje po tagach bez wywołania modelu.

- Elementy z `wardrobe.list(ownerId)` mają `tags`: tablicę ciągów znaków, pustą, gdy element nie ma tagów. Starsze wersje Engine pomijają to pole.
- `wardrobe.setTags(ownerId, itemId, tags)` zastępuje tagi jednego elementu, pozostawiając resztę karty. Zwraca tagi w zapisanej formie: przycięte, najwyżej po 40 znaków i 20 na element, z pominięciem duplikatów bez względu na wielkość liter (pierwsza pisownia zostaje). `[]` je czyści. Czeka na swoją kolej razem z zapisami tej karty z edytora i nie wymaga wersji karty. Wymaga `character-write` i zgłasza błąd przy nieznanym właścicielu lub elemencie. Starsze wersje Engine nie udostępniają tej metody, więc sprawdź jej obecność.

Jak każdy zapis pakietu do karty, zmianę tagów może nadpisać zapis wersji roboczej tej karty z edytora otwartego wcześniej; edytor wysyła całą garderobę. Do tagów używaj `setTags` zamiast `resources.updateCharacterExtensions`: to wywołanie zastępuje całą wartość `wardrobe`, więc każdy element, którego pakiet nie odeśle, przepada.

Na przykład agent aplikacji ubiera dwoje mieszkańców na randkę w jeden z ich strojów `date`, a pakiet zarządzający jednorazowo dodaje tagi garderobie, która ich nie ma:

```ts
const { wardrobe } = context.api.runtime;
const items = (await wardrobe?.list(villagerId)) ?? [];
// Tags keep the spelling the user typed, so compare without case.
const dateOutfits = items.filter(
  (item) => item.kind === "outfit" && item.tags?.some((tag) => tag.toLowerCase() === "date"),
);
const outfit = dateOutfits[Math.floor(Math.random() * dateOutfits.length)];
if (outfit) save.villagers[villagerId].outfitId = outfit.id;

// A manager with character-write: one model run suggests tags, then each item is written alone.
for (const [itemId, tags] of Object.entries(suggestedTags)) {
  await wardrobe?.setTags?.(villagerId, itemId, tags);
}
```

<a id="capability-api-1840-package-calls-follow-the-connections-prompt-caching"></a>

### Capability API 1.840: wywołania pakietów stosują się do ustawień pamięci podręcznej promptu w połączeniu

Wywołanie `chatComplete` przez `api.runtime.languageModels` stosuje się do ustawień **Enable prompt caching**, **Cache depth** i **Extended token caching (1 hour)** w swoim połączeniu, tak jak każde inne wywołanie w tym połączeniu. Sekcje 1.814 i 1.815 opisują, jak każde z tych ustawień wpływa na wywołanie pakietu.

Przed 1.840 usługa Anthropic zapisywała w pamięci podręcznej oznaczone wywołanie nawet wtedy, gdy zapisywanie w pamięci podręcznej było w połączeniu wyłączone, ale nigdy nieoznaczonego, usługa OpenRouter nie dostawała `cache_control` w wywołaniu pakietu, połączenie Claude (Subscription) stosowało swoją godzinną pamięć podręczną tylko przy oznaczonych wywołaniach i nigdy nie przyjmowało `"5m"`, a opcja `cacheTtl` miała pierwszeństwo przed godzinną pamięcią podręczną ustawioną w połączeniu. Pakiet nie musi niczego zmieniać. Zadeklaruj wersję 1.840 tylko wtedy, gdy pakiet polega na tym zachowaniu.

### Capability API 1.839: garderoba

`api.runtime.wardrobe` odczytuje garderobę postaci albo persony napisaną przez autora. Brak `wardrobe` oznacza starszą wersję Engine. Agent aplikacji może zachowywać wybory ubrania we własnym zapisie bez zmiany wyborów czatu.

- `list(ownerId)` zwraca elementy `{ id, name, kind, description, spriteFolder, pictures }`. `kind` to `"outfit"` albo `"form"`, `description` to proza elementu, a `spriteFolder` to nazwa powiązanego folderu albo null, gdy go odłączono lub usunięto. Obrazy mają `index` i opcjonalne `label` z zapisanego podpisu, nigdy ścieżkę przechowywania. Nieznani właściciele zwracają pustą listę.
- `readPicture(ownerId, itemId, index)` zwraca `{ base64, mimeType }` albo null, gdy obraz już nie istnieje. Te odczyty nie wymagają uprawnień.
- `active(ownerId, { chatId })` odczytuje `{ outfit, form }` czatu z uprawnieniem `chat-read`. Nieistniejące czaty i nieaktualne identyfikatory elementów zwracają null w odpowiednich miejscach.
- `setActive(ownerId, { chatId, outfitId?, formId? })` zmienia wybory czatu z uprawnieniem `chat-write`. Pominięte miejsca pozostają bez zmian; null czyści miejsce. Każdy identyfikator musi wskazywać istniejący element odpowiedniego rodzaju. Narrator, Illustrator i sprite'y uwzględniają nowy wybór od następnej odpowiedzi. Otwarty czat pokazuje go po ponownym wczytaniu czatu, które następuje po każdej odpowiedzi, więc zmiana w trakcie tury (przez agenta trackera) pojawia się wraz z tą odpowiedzią; zmiana w bezczynnym czacie pojawia się przy następnej.

`sprites.resolve` przyjmuje też `wardrobeItem`, identyfikator elementu. Jego istniejący folder ma pierwszeństwo przed `outfit`; nieznany element albo usunięty folder pozostawia zwykłe dopasowanie stroju. Obowiązuje ta sama reguła folderu co w czacie: stroje pozwalają zastępować brakujące wyrazy twarzy, a forma pozostaje w swoim folderze dla rodziny sprite'ów obecnej w folderze. Kliencka trasa `/api/sprites/:ownerId/match` przyjmuje ten sam parametr.

Na przykład agent aplikacji ubiera mieszkańca w "Rain gear" we własnym zapisie i pokazuje uśmiechnięty sprite tego stroju. Jeśli żaden zapisany sprite nie pasuje, odczytuje obrazy garderoby jako obrazy referencyjne do generowania:

```ts
const { wardrobe, sprites } = context.api.runtime;
const item = (await wardrobe?.list(villagerId))?.find((entry) => entry.name === "Rain gear");
if (item) {
  save.villagers[villagerId].outfitId = item.id;
  const picture = await sprites?.resolve(villagerId, {
    kind: "expression", expression: "happy", wardrobeItem: item.id,
  });
  if (picture?.source === "selected" || picture?.source === "library") return picture.sprite.url;
  const references = (await Promise.all(item.pictures.map(({ index }) =>
    wardrobe!.readPicture(villagerId, item.id, index),
  ))).filter((image) => image !== null).map((image) => image.base64);
  // Pass `referenceImages: references` when generating the missing happy picture.
}
```

<a id="capability-api-1838-persona-records-carry-the-card"></a>

### Capability API 1.838: rekordy person zawierają kartę

`runtime.resources.listPersonas()` i `createPersona()` zwracają personę tak, jak `listCharacters()` zwraca postać:

- `data` to karta persony napisana przez autora (obiekt CharacterData). Imię, opis, osobowość, scenariusz, przykładowy dialog i tagi leżą na jego najwyższym poziomie; historia postaci, wygląd, About me, kolory, wygląd do obrazów i paski stanu (`personaStats`) leżą w `data.extensions`.
- `comment`, `avatarPath`, `isActive` (zapisany tekst `"true"` / `"false"`), `createdAt` i `updatedAt` leżą w rekordzie.
- `data.avatarPath` powtarza `avatarPath` z rekordu, więc pakiet, który wciąż czyta płaski wiersz, zachowuje prawdziwą ścieżkę portretu. To kopia dla zgodności, a nie część karty: czytaj `avatarPath` z rekordu.

Przed 1.838 `data` było płaskim wierszem persony (`data.appearance`, `data.tags` jako tekst JSON). Czytaj oba kształty, preferując pola rekordu i `data.extensions.<key>`, żeby jedna wersja pakietu działała na starszych i nowszych wersjach Engine. Zapisy (`createPersona`, `updatePersona`) przyjmują te same pola co dawniej.

<a id="capability-api-1858-clean-speech-text-the-way-speak-does"></a>

### Capability API 1.858: czyszczenie tekstu mowy tak jak w funkcji Speak

`services.tts.ttsService.cleanSpeechText(text)` zwraca tekst kwestii, który ma zostać wypowiedziany po oczyszczeniu go przez zapisane ustawienia syntezy mowy użytkownika. Funkcja Speak i automatyczne odtwarzanie przepuszczają każdą kwestię przez to samo czyszczenie, więc pakiet, który sam odtwarza głos swoich kwestii przez `speak` lub `speakSequence`, pomija to, co użytkownik wybrał tam do pominięcia, na przykład tekst w nawiasach, zawartość tagów i bloki kodu, oraz usuwa formatowanie markdown i tagi scen. Gdy nie zostaje nic do powiedzenia, metoda zwraca `""`, więc pomiń taką kwestię.

- Działa synchronicznie. Odczytuje ustawienia, które funkcja Speak już wczytała, i nigdy nie wywołuje serwera. Dopóki się nie wczytają, obowiązują ustawienia domyślne.
- Wynikiem jest zwykły tekst w jednym wierszu, przeznaczony do syntezy. Nadal pokazuj oryginalny tekst.
- Metoda tylko czyści tekst. Nie wyodrębnia dialogów na potrzeby **Only read dialogues** (czytanie tylko dialogów), nie dzieli też odpowiedzi między mówców ani nie wybiera głosów; funkcja Speak robi to osobno. Przy włączonym **Only read dialogues** `cleanSpeechText('She walks. "Hello."')` nadal zwraca narrację, więc pakiet, który odtwarza głos narracji, sam decyduje, czy ją pominąć.
- Przekaż oczyszczony tekst zarówno do `prepareAudio`, jak i do późniejszego `speak` lub `speakSequence`. Pamięć podręczna znajduje klip wyłącznie po jego `cacheKey`, więc klip przygotowany z surowego tekstu zostałby odtworzony zamiast oczyszczonej kwestii.

Nie wymaga żadnego uprawnienia. Starsze wersje silnika nie mają tej metody, więc sprawdź `typeof ttsService.cleanSpeechText === "function"` i zachowaj własne czyszczenie jako rozwiązanie zapasowe. Zadeklaruj wersję 1.858 tylko wtedy, gdy pakiet nie może bez niej działać.

<a id="capability-api-1835-prepare-voice-clips-ahead"></a>

### Capability API 1.835: przygotowanie klipów głosowych z wyprzedzeniem

`services.tts.ttsService.prepareAudio(text, options?)` tworzy klip kwestii we wspólnej pamięci podręcznej audio, nie odtwarzając go. Wywołaj ją z tym samym tekstem i opcjami, których użyje późniejsze `speak` lub `speakSequence`: `cacheKey`, `cacheAliases`, `voice`, `speaker`, `tone` i `audioConnectionId`. To wywołanie zacznie wtedy odtwarzanie od razu, bez drugiej syntezy.

- Klip, który jest już w pamięci podręcznej albo właśnie tworzy go inne wywołanie, nie jest tworzony ponownie.
- Odtwarzanie nigdy nie jest zatrzymywane ani zmieniane, więc pakiet może przygotowywać kolejne kwestie, gdy jedna jest odtwarzana.
- Kwestia bez tekstu lub bez `cacheKey` jest pomijana, bo nic nie mogłoby znaleźć jej klipu.
- `options.signal` zatrzymuje tylko czekanie. Wysłana już synteza trwa dalej i trafia do pamięci podręcznej, chyba że ustawiono `abortCacheGenerationOnAbort`.

Nie wymaga żadnego uprawnienia. Starsze wersje silnika nie mają tej metody, więc sprawdź `typeof ttsService.prepareAudio === "function"` i nadal odtwarzaj głos kwestii, gdy się pojawiają. Zadeklaruj wersję 1.835 tylko wtedy, gdy pakiet nie może bez niej działać.

### Capability API 1.834: zapisane sprite'y i zasada wyboru grafiki

`api.runtime.sprites` odczytuje zapisane sprite'y postaci lub persony, żeby pakiet korzystał z grafiki, którą użytkownik już ma, zanim narysuje nową. Nie wymaga uprawnień. Starsze wersje silnika nie udostępniają tego API, więc sprawdź, czy istnieje.

- `list(ownerId)`: każdy zapisany sprite jako `{ handle, kind, name, label, folder, url, mimeType }`. `kind` to `"expression"` (twarz) albo `"full-body"`. `folder` to folder sprite'ów, w którym go zapisano; użytkownicy często nazywają go od stroju. Sprite'y SVG są pomijane, bo żaden model obrazów ich nie odczytuje.
- `resolve(ownerId, { kind, expression?, outfit?, selected?, maxReferences? })`: stosuje zasadę wyboru grafiki, sprawdzając poniższe możliwości w tej kolejności.
  1. `selected`: uchwyt zapisanego sprite'a wybranego przez użytkownika, na przykład obrazu założonego stroju. Ma pierwszeństwo, dopóki istnieje: `{ source: "selected", sprite }`.
  2. Zapisany sprite, który już przedstawia to, czego dotyczy żądanie: `{ source: "library", sprite, match }`. Wyraz twarzy (lub poza przy całej sylwetce) musi pasować nazwą, a strój nazwą folderu albo słowem w nazwie (`happy_winter_coat`, zobacz [warianty nazw](../characters/sprites.md#name-variants)). Bez wyrazu twarzy pasuje domyślny obraz dla danego stroju (neutralny, bezczynny, domyślny). Właściwa twarz w innym stroju nie jest dopasowaniem.
  3. Zapisane sprite'y, na podstawie których można narysować obraz: `{ source: "reference", references }`, do `maxReferences` (od 1 do 4, domyślnie 4), od najlepszych: obrazy danego stroju, wyraz twarzy w innym stroju, potem domyślny obraz twarzy i domyślny obraz całej sylwetki. Odczytaj je przez `read` i przekaż jako `referenceImages` do `integrations.images.generate`.
  4. `{ source: "none" }`: narysuj na podstawie opisu postaci.
- `read(ownerId, handle)`: `{ base64, mimeType, transparent }` albo null, gdy sprite już nie istnieje. `transparent` ma wartość true, gdy obraz już ma przezroczyste tło, więc zachowaj go bez zmian: nie przepuszczaj go przez usuwanie tła.

Grafika przechowywana przez sam pakiet dla konkretnego wyboru, na przykład strojów Otome Hearth lub sezonowej odzieży Life Sim, ma pierwszeństwo przed tym wszystkim i nie wymaga wywołania. Widok klienta otrzymuje tę samą odpowiedź z `GET /api/sprites/:ownerId/match?kind=expression&expression=happy&outfit=winter%20coat`.

```ts
const sprites = context.api.runtime.sprites;
const pick = sprites ? await sprites.resolve(characterId, { kind: "full-body", expression: "wave", outfit }) : null;
if (pick?.source === "selected" || pick?.source === "library") return pick.sprite.url;
const references =
  pick?.source === "reference"
    ? (await Promise.all(pick.references.map((entry) => sprites!.read(characterId, entry.handle))))
        .filter((picture) => picture !== null)
        .map((picture) => picture.base64)
    : [];
// Generate with `referenceImages: references`, and ask for a transparent picture only on a connection that can
// make one (its Transparent backgrounds setting).
```

<a id="capability-api-1816-animated-gif-images"></a>

### Capability API 1.816: animowane obrazy GIF

`images.generate` przyjmuje w żądaniu `animation: { frameCount?, frameDurationMs? }` i wtedy zwraca jeden zapętlony GIF: `mimeType: "image/gif"`, `ext: "gif"`, który `images.save` zapisuje jako plik `.gif`. `{}` oznacza wartości domyślne Engine, czyli 9 klatek po 200 ms. Engine ogranicza `frameCount` do zakresu od 2 do 12, a `frameDurationMs` do zakresu od 20 do 2000 z krokiem 10, i sam wybiera rozmiar klatki: najmniejszą prawidłową klatkę o kształcie wyznaczonym przez `width` i `height`, na przykład 816x816 dla kwadratu albo 608x1088 dla proporcji 9:16. Dwanaście klatek tego rozmiaru ma łącznie mniej niż udokumentowane przez OpenAI 8 294 400 pikseli.

GIF-y tworzy tylko GPT Image 2.6 Flare albo Sunburst (`gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`) w połączeniu OpenAI. GIF powstaje wyłącznie na podstawie promptu: OpenAI tworzy GIF-y tylko w punkcie końcowym `/v1/images/generations`, który nie przyjmuje obrazu. Engine odrzuca takie żądania jeszcze przed przydzieleniem miejsca w kolejce i przed jakimkolwiek płatnym wywołaniem, zwracając błąd, którego `code` to `"animation-unsupported"`:

- Połączenie, które nie potrafi tworzyć GIF-ów (ChatGPT (Codex login), OpenRouter, NanoGPT, ToAPIs albo dowolna inna usługa lub model): "This image connection can't make GIFs. Use GPT Image 2.6 Flare or Sunburst on an OpenAI connection."
- Obraz, czyli niepusty wpis `referenceImage` lub `referenceImages` albo `referenceIsCanvas: true`: "A GIF is drawn from the prompt alone, so it can't start from a picture."

Pusta tablica `referenceImages` i pusty ciąg znaków nie liczą się jako obraz. `POST /api/characters/avatar-generation` przyjmuje to samo `animation` w treści żądania i na te odmowy odpowiada kodem 400 `{ error, code: "animation-unsupported" }`. W pozostałych przypadkach pole `image` w odpowiedzi to adres URL `data:image/gif;base64,…`.

Gdy usługa odpowie na żądanie GIF-a nieruchomym obrazem, kończy się to błędem "The image service sent back a still picture instead of a GIF." Za tę odpowiedź już zapłacono, więc liczy się ona jako nieudana próba, a połączenie zapasowe żądania dostaje jedną próbę, jeśli potrafi tworzyć GIF-y. Połączenie zapasowe, które nie potrafi tworzyć GIF-ów, jest pomijane. Własne parametry połączenia mogą dodawać opcje takie jak `complexity` i ustawiać `quality`, tak jak przy nieruchomych obrazach, ale nie mogą zmienić modelu, rozmiaru ani klatek, nie mogą też dodać `background`, `output_compression`, `stream`, `partial_images`, `response_format` ani `prompt_rewriter`. Żądanie GIF-a wysyła `quality` tylko wtedy, gdy ma ono wartość `low`, `medium`, `high`, `xhigh` lub `max`; przy wartości domyślnej (Auto) pomija to pole, więc obowiązuje ustawienie domyślne OpenAI.

Starszy Engine ignoruje `animation` i tworzy nieruchomy obraz, a to kosztuje tyle, ile jeden obraz. Zanim poprosisz o GIF, sprawdź wersję Engine, żeby starszy Engine nie obciążył cię kosztem nieruchomego obrazu, którego nie chcesz:

- Pakiet klienta odczytuje `__MARINARA_HOST__.capabilityApi`.
- Pakiet serwerowy odczytuje pole `api.runtime.capabilityApi`, dodane w wersji 1.816. Starsze wersje Engine pomijają to pole, więc brak wartości oznacza starszy Engine.

```ts
const host = context.api.runtime.capabilityApi;
const makesGifs = !!host && (host.major > 1 || (host.major === 1 && host.minor >= 816));
const result = await context.api.runtime.integrations!.images.generate(source, baseUrl, apiKey, serviceHint, {
  prompt,
  width: 1024,
  height: 1024,
  ...(makesGifs ? { animation: {} } : {}),
});
const isGif = result.mimeType === "image/gif";
```

W Engine w wersji 1.816 przechwyć błąd z `code === "animation-unsupported"`, żeby zamiast tego utworzyć nieruchomy obraz. Zadeklaruj wersję 1.816 tylko wtedy, gdy pakiet nie może działać bez GIF-ów. Uprawnienia nie są potrzebne.

<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>

### Capability API 1.817: powiadamianie pakietu o utworzeniu gałęzi czatu

Usługa `long-term-memory:runtime` może dodać opcjonalną metodę `chatBranched({ chatId, parentChatId })`.
Engine wywołuje ją raz i czeka na jej zakończenie, gdy powstaje gałąź czatu: po tym, jak trasa tworzenia gałęzi skończy
kopiowanie (wiadomości, metadanych i migawek), a przed zwróceniem nowego czatu, więc wiadomości gałęzi i metadane
`branchParentChatId` są już w trakcie wywołania dostępne do odczytu. Pakiet może jej użyć, żeby poprawić kopię, zanim
ktokolwiek ją odczyta.

Błędy i wywołania trwające dłużej niż kilka sekund są zapisywane w logach i ignorowane; gałąź jest zwracana w każdym
przypadku. Bez tej metody nic się nie zmienia. Starsze wersje Engine nigdy jej nie wywołują, więc
pakiet musi sobie radzić także bez tego wywołania. Uprawnienia nie są potrzebne.

### Capability API 1.818: embeddingi z połączenia wybranego przez pakiet

`api.runtime.embeddingsFor(connectionId)` pobiera obsługę embeddingów ze źródła wskazanego przez własne ustawienie pakietu, zamiast z połączenia agenta używanego przez `resolveEmbeddings()`. W przeciwieństwie do `resolveEmbeddings()` nigdy nie przechodzi awaryjnie na domyślne **Embeddingi** całej aplikacji.

| `connectionId` | Wynik |
| --- | --- |
| `null` | Wbudowany lokalny model embeddingów MiniLM. |
| Identyfikator połączenia | Własne źródło embeddingów tego połączenia: **Dostawca embeddingów**, **URL punktu końcowego embeddingów** i model embeddingów, ustalane tak jak przez **Testuj embedding**. |
| Identyfikator nieistniejącego połączenia lub połączenie bez działającego źródła embeddingów | `null`. Zapisuje zdarzenie w logu i zwraca wynik; nie zgłasza wyjątku. |

Zwrócony host ma tę samą postać co `resolveEmbeddings()`: `spaceId`, `label` i `embed(texts, signal?, inputType?)`, z tymi samymi limitami (128 tekstów, łącznie 200 000 znaków) i typem wejścia z 1.68. `embed` zwraca `null`, gdy wywołanie się nie powiedzie. Każde źródło ma własne `spaceId`, więc po zmianie ustawienia ponownie wygeneruj zapisane wektory.

```ts
const runtime = api.runtime;
const chosen = settings.embeddingConnectionId ?? null; // null: the built-in local model
const embeddings =
  typeof runtime.embeddingsFor === "function"
    ? ((await runtime.embeddingsFor(chosen)) ?? (await runtime.embeddingsFor(null)))
    : await runtime.resolveEmbeddings();
const [queryVector] = (await embeddings?.embed([query], signal, "query")) ?? [];
```

Starsze wersje aplikacji Marinara Engine nie mają tej metody, więc przed wywołaniem sprawdź jej istnienie i zastosuj rozwiązanie zastępcze jak w przykładzie. Zadeklaruj 1.818 tylko wtedy, gdy pakiet nie może bez niej działać. Nie wymaga uprawnienia.

<a id="capability-api-1820-showing-a-package-in-agent-activity"></a>

### Capability API 1.820: pokazywanie pakietu w aktywności agentów

Slot `chat-activity` umieszcza twoją własną kartę w panelu Aktywność agentów czatu, otwieranym ikoną aktywności agentów w szufladzie czatu i panelu trackera. Zadeklaruj go w `contributions.slots` i zarejestruj widok `activity`; aplikacja montuje jeden element dla każdego aktywnego pakietu, który ma punkt wejścia klienta i działa w czacie (identyfikator pakietu należy do włączonych agentów czatu). Pojawia się za stanem i wynikami agentów, a przed zapisanymi wynikami własnych agentów.

```json
{ "contributions": { "slots": ["chat-activity"] } }
```

Element otrzymuje `chatId` i `onOpenAgentSettings()`, które otwiera stronę agenta danego pakietu, oraz zwykłe właściwości tożsamości capability i lokalizacji. Aplikacja nie dodaje ramki wokół elementu: narysuj własną kartę i nie renderuj niczego, gdy nie masz nic do pokazania. Po wczytaniu kodu klienta pusty element nie zajmuje miejsca. Gdy zamontowana jest dowolna karta pakietu, panel nie pokazuje "Brak aktywności agentów", więc pokaż własny komunikat bezczynności, jeśli go potrzebujesz.

Deklaracja wersji jest wymagana: aplikacja Marinara Engine starsza niż 1.820 odrzuca manifest, więc pakiet deklarujący `chat-activity` deklaruje 1.820.

#### Sygnalizowanie pracy pakietu lub potrzeby uwagi

`__MARINARA_HOST__.stores.agent.getState().setPackageActivity(packageId, chatId, { busy?, alert? })` wyróżnia ikonę aktywności agentów tego czatu (`packageId` to `id` manifestu), wszędzie, gdzie ta ikona występuje (w szufladzie czatu, jej odłączonym oknie i panelu trackera). Gdy dowolny pakiet zgłasza `busy: true`, ikona obraca się jak przy własnych agentach czatu; `alert: true` pokazuje kropkę. Pominięte pole zachowuje wartość, a wpis z obiema wartościami false jest usuwany. Sygnały są przechowywane osobno dla każdego czatu, więc po zmianie czatu widać tylko jego sygnały.

```ts
const agent = globalThis.__MARINARA_HOST__?.stores.agent?.getState();
agent?.setPackageActivity?.(id, chatId, { busy: true });
try {
  await doWork();
} finally {
  agent?.setPackageActivity?.(id, chatId, { busy: false });
}
```

Aplikacja nigdy sama nie usuwa sygnału, nawet po odmontowaniu elementu `activity` (ikona jest najważniejsza, gdy panel jest zamknięty): pakiet musi go wyczyścić, a odświeżenie lub `reset()` czyści wszystko. Zmiana czatu go pozostawia. Pakiet zajęty lub zgłaszający uwagę też liczy się jako aktywność, więc panel nie pokazuje "Brak aktywności agentów"; połącz sygnał z kartą `activity`, żeby panel miał co wyświetlić. Starsze wersje aplikacji nie mają tej metody, więc sprawdź jej istnienie jak wyżej. Zadeklaruj 1.820 tylko wtedy, gdy pakiet nie może bez niej działać. Nie wymaga uprawnienia.

### Capability API 1.833: lista migawek World State czatu

`persistence.getGameState(chatId)` zwraca tylko najnowszy zatwierdzony stan World State. `persistence.listGameStates(chatId)`
zwraca zatwierdzoną migawkę aktywnego swipe'a każdej wiadomości, w kolejności wiadomości, każdą w takim samym formacie rekordu jak
`getGameState`. Pakiet może odczytać datę w świecie opowieści zapisaną przez tracker dla dowolnej wiadomości, zamiast prosić model,
żeby znalazł ją w tekście.

Wiadomość bez zatwierdzonej migawki, migawka zapisana dla swipe'a, którego użytkownik nie zachował, migawka, której wiadomość
usunięto, oraz migawka niepowiązana z wiadomością są pomijane, więc ostatni wpis może się różnić od `getGameState`. Metoda wymaga
uprawnienia `chat-read`, tak jak `getGameState`, i służy tylko do odczytu. Starsze wersje silnika nie mają tej metody,
więc sprawdź jej istnienie jak wyżej. Zadeklaruj 1.833 tylko wtedy, gdy pakiet nie może bez niej działać.

```ts
const states = (await api.runtime.persistence.listGameStates?.(chatId)) ?? [];
```

<a id="capability-api-1391-advanced-memory-scene-summaries-and-the-memory-block"></a>

### Capability API 1.391: podsumowania scen funkcji Advanced memory i blok pamięci

`persistence.listChatSummaries(chatId)` zwraca też `advancedMemory`: włączone, ukończone podsumowania scen funkcji
Advanced memory dla danego czatu, w kolejności zapisania; scena podsumowana ponownie trafia na koniec,
więc do ustalenia kolejności fabularnej użyj `startMessageId`. Każde podsumowanie zawiera `id`, `sceneId`, `kind` (`"scene"`), `title`,
`content`, `timeline`, `startMessageId`, `endMessageId`, `audienceCharacterIds`, `sourceFingerprint`,
`updatedAt` i `memory`. Starsze czaty mogą zawierać kilka kopii jednej sceny z tym samym `sceneId`.
Rekordy stałe, tymczasowe, fragmentów i osobistych wspomnień nie są uwzględniane.

Usługa `long-term-memory:runtime` może dodać opcjonalną metodę `summaryMemoryInstruction()`, która
zwraca jeden akapit lub `null`. Gdy czat ma Long-Term Memory na liście aktywnych agentów, Engine
dołącza ten akapit do każdego żądania pierwszego przebiegu podsumowywania sceny (dla każdej części sceny podzielonej na
kilka części) i prosi o ciąg znaków `"memory"` w tej samej odpowiedzi JSON. Zapisuje ten ciąg bez zmian i zwraca go jako `memory`; Engine nigdy go nie parsuje,
więc za jego format odpowiada pakiet. Scena podsumowana w kilku częściach otrzymuje blok każdej części, a bloki są łączone
z pustym wierszem pomiędzy nimi; żądania łączące podsumowania nigdy nie otrzymują tych bloków. Akapit ma limit 4 000
znaków.

`memory` ma wartość `null`, gdy odpowiedź nie zawierała bloku, po ręcznej edycji podsumowania przez użytkownika oraz w rekordach
zapisanych przed wersją 1.391. Bez tej metody lub w czacie, który nie ma Long-Term Memory na liście agentów, żądanie
podsumowania pozostaje bez zmian.

Blok to jeden płaski ciąg znaków utworzony na podstawie całej sceny, łącznie z wiadomościami, których niektórzy uczestnicy nigdy
nie widzieli; w odróżnieniu od streszczenia nie ma sekcji dla poszczególnych odbiorców. Pakiet, który pokazuje wspomnienia postaci, musi
samodzielnie filtrować rekordy według `audienceCharacterIds`.

Starsze wersje Engine nie zwracają `advancedMemory`: sprawdź, czy to pole istnieje, albo zadeklaruj wersję 1.391.

```ts
const scenes = (await api.runtime.persistence.listChatSummaries?.(chatId))?.advancedMemory ?? [];
```

### Capability API 1.390: Engine rysuje nagłówek strony agenta

Pakiet z `contributions.agentDetail` może ustawić `"header": "engine"`. Engine rysuje wtedy taki sam nagłówek jak na pozostałych stronach agentów: przycisk Wstecz, baner sklepu i logo, nazwę, przełącznik Active dla otwartego czatu, przycisk **Przeczytaj, jak działa ten agent** z ikoną książki (od wersji 1.846) oraz opcję zarządzania pakietem. Widok `detail` otrzymuje dwa dodatkowe propsy: `engineHeader: true` i `headerSlot`, element w sekcji akcji nagłówka. Ukryj własny nagłówek, gdy ustawiono `engineHeader`, a dodatkowe przyciski nagłówka (na przykład „Dodaj wspomnienia” lub pomoc) renderuj w `headerSlot` za pomocą portalu React albo `appendChild`. Przy pierwszym renderowaniu `headerSlot` ma wartość `null`, więc poczekaj na następną aktualizację propsów. Bez tej flagi pakiet zachowuje całą stronę jak dotychczas. Po ustawieniu flagi zadeklaruj Capability API 1.390.

<a id="capability-api-1389-hide-or-show-messages-from-the-ai"></a>

### Capability API 1.389: ukrywanie wiadomości przed AI i ich ponowne pokazywanie

`persistence.setMessagesHiddenFromAI(chatId, messageIds, hidden)` ukrywa wiadomości jednego czatu przed AI
albo ponownie je pokazuje, tak jak podsumowanie silnika z opcją **Hide summarised messages** (ukrywanie podsumowanych wiadomości). Wymaga
uprawnienia `chat-write` i zmienia wiadomość oraz każdy jej swipe. Wywołanie dla nieznalezionego czatu jest odrzucane.

- Identyfikatory, które nie należą do wiadomości tego czatu, są ignorowane.
- Wiadomość, której widoczność użytkownik ustawił ręcznie, nigdy nie jest zmieniana.
- Metoda zwraca identyfikatory wiadomości, których flagę zmieniło to wywołanie. Wiadomość już ukryta (na przykład przez
  podsumowanie) nie jest zwracana, więc zapisz zwrócone identyfikatory i później pokaż ponownie tylko te wiadomości.

Starsze wersje silnika nie mają tej metody: sprawdź, czy istnieje, albo zadeklaruj wersję 1.389.

```ts
const hidden = (await api.runtime.persistence.setMessagesHiddenFromAI?.(chatId, messageIds, true)) ?? [];
```

<a id="capability-api-1388-a-service-only-the-engine-can-read"></a>

### Capability API 1.388: usługa, którą może odczytać tylko silnik

Każdą usługę zarejestrowaną przez pakiet mogą odczytać wszystkie pozostałe pakiety przez `runtime.services.get(key)`.
Usługa przeznaczona wyłącznie dla silnika, na przykład środowisko uruchomieniowe wywoływane przez silnik podczas generowania, przyjmuje trzeci argument:

```ts
api.registerService("my-package:runtime", service, { hostOnly: true });
```

Własna funkcja wyszukiwania silnika nadal ją zwraca. `runtime.services.get` zwraca dla niej `null` każdemu pakietowi,
także jej właścicielowi. Zwolnienie usługi usuwa flagę, więc klucz można zarejestrować ponownie bez niej. Silnik starszy niż
1.388 ignoruje ten argument, więc usługa pozostaje w nim dostępna do odczytu; nie polegaj na `hostOnly`, jeśli chodzi o poufność
w starszych wersjach silnika.

<a id="capability-api-1387-read-a-chats-summaries"></a>

### Capability API 1.387: odczyt podsumowań czatu

`persistence.listChatSummaries(chatId)` zwraca podsumowania przechowywane przez silnik dla danego czatu, więc pakiet nie musi ich odczytywać z metadanych czatu. Wymaga uprawnienia `chat-read`, tak jak `listMessages`, i zwraca kopie:

- `day` i `week`: podsumowania trybu Conversation według daty (`"DD.MM.YYYY"`, tydzień według daty jego poniedziałku), każde w postaci `{ summary, keyDetails }`.
- `rolling`: wpisy podsumowania narastającego w kolejności czatu, również wyłączone (sprawdź `enabled`). Czat zawierający tylko starsze pojedyncze podsumowanie zwraca je jako jeden wpis z `origin: "legacy"`, z datą ostatniej aktualizacji czatu.
- `gameSessions`: podsumowanie każdej poprzedniej sesji gry w trybie Game. Każdy wpis jest kompletny: brakujące pole tekstowe jest odczytywane jako `""`, brakująca lista jako `[]`, starsza lista `revelations` dołącza do `keyDiscoveries`, a brakujące `sessionNumber` przyjmuje pozycję wpisu (od 1). Wpis bez daty otrzymuje czas ostatniej aktualizacji czatu.

Dla czatu bez podsumowań lub nieznalezionego zwracane są puste wartości. Starsze wersje silnika nie mają tej metody: sprawdź, czy istnieje, albo zadeklaruj wersję 1.387.

```ts
const { day, week, rolling, gameSessions } = (await api.runtime.persistence.listChatSummaries?.(chatId)) ?? {};
```

<a id="capability-api-1386-open-a-connection-and-raw-generation-for-packages"></a>

### Capability API 1.386: otwieranie połączenia i surowa generacja z pakietów

Widok przeglądarki otrzymuje `openConnection(connectionId)`. Funkcja otwiera edytor wskazanego zapisanego połączenia. Pakiet z wyborem połączenia może więc udostępnić **Edit connection** (edytuj połączenie) zamiast własnych ustawień dostawcy. Po zamknięciu edytora Home wraca do zakładki pakietu; po wyjściu inną drogą, na przykład przez otwarcie czatu, nie wraca. W układzie na komputerze Home i widok pakietu są odmontowywane na czas otwarcia edytora: najpierw zapisz wpisane treści. Starsze wersje silnika nie mają tej funkcji, więc przed pokazaniem przycisku sprawdź, czy istnieje `openConnection`.

```ts
if (typeof props.openConnection === "function") props.openConnection(connectionId);
```

Pakiet przeglądarkowy może też generować tekst z użyciem zapisanego połączenia bez własnej części serwerowej: przez `POST /api/generate/raw` w kliencie API hosta, który dodaje nagłówki CSRF i administratora.

- `connectionId`: zapisane połączenie. Obowiązują jego parametry; `parameters` (`temperature`, `maxTokens`, `maxContext`, `topP`, `topK`, `minP`, `frequencyPenalty`, `presencePenalty`, `reasoningEffort`, `verbosity`, `serviceTier`, `customParameters`, `enabledParameters`) nadpisuje je pojedynczymi polami.
- `messages`: od 1 do 200 wiadomości `{ role: "system" | "user" | "assistant", content }`. Sąsiadujące wiadomości z tą samą rolą są łączone, a prompt jest dopasowywany do kontekstu modelu jak przy generacji w samym silniku.
- `streaming`: `true` zwraca zdarzenia wysyłane przez serwer; w przeciwnym razie odpowiedź to `{ content, runId }` albo `{ aborted: true, runId }`.
- `runId`: twój identyfikator generacji. `POST /api/generate/raw/abort` z `{ runId }` zatrzymuje ją, podobnie jak zamknięcie żądania.
- `debugMode` (1.386): przekaż `debugMode` z widoku przeglądarki. Gdy ma wartość true albo serwer działa z `DEBUG_AGENTS`, serwer zapisuje w logu ostateczne wiadomości wysłane do dostawcy i odpowiedź. Treść żądania jest sprawdzana ściśle, więc starszy silnik odrzuci to pole: wysyłaj je tylko z wartością true, z pakietu deklarującego 1.386.

Zdarzenia to `raw_started` (`{ runId }`), `token` (kolejny fragment tekstu), `result` (`{ content }`, cały tekst), `aborted`, `error` (komunikat), `fallback_used`, gdy odpowiedziało połączenie zapasowe silnika, oraz `done`, zawsze na końcu.

<a id="capability-api-150-professor-mari-actions"></a>

### Capability API 1.50: akcje dla Professor Mari

Pakiet z nowym uprawnieniem `mari-actions` może oferować nazwane akcje dla Professor Mari. Rejestruje jedną usługę pod własnym identyfikatorem; narzędzie `package_service` postaci Mari wyświetla akcje i wykonuje wybraną na prośbę użytkownika.

```ts
export async function activate({ api }) {
  api.registerService("mari-actions:my-package", {
    list: () => [
      {
        name: "add-idea",
        summary: "Give a Creator an idea for a post.",
        inputs: { accountId: "The Creator.", text: "The idea." },
      },
    ],
    run: async (name, input, { signal }) => {
      const parsed = schemas[name]?.safeParse(input);
      if (!parsed?.success) return { ok: false, status: 400, error: "Invalid input." };
      return { ok: true, value: await doIt(name, parsed.data, signal) };
    },
  });
}
```

Ważne reguły:

- Klucz musi mieć postać `mari-actions:<package-id>` dla rejestrującego pakietu. Brak uprawnienia lub identyfikator innego pakietu powoduje wyjątek, więc wykonywana akcja zawsze należy do wskazanego pakietu.
- `list()` zwraca wpisy `{ name, summary?, inputs? }`. Nazwy mają 1–80 liter, cyfr, `.`, `_` lub `-`; pozostałe wpisy nie są wyświetlane. Mari czyta `summary` i `inputs`, więc używaj jasnego języka. Widoczne i wykonywalne jest tylko pierwszych 50 akcji. Mari widzi najwyżej 40 wejść na akcję; nazwy są obcinane do 80 znaków, każdy tekst do 300. `list()` musi odpowiedzieć w 5 sekund, inaczej akcje pakietu są pomijane.
- `run(name, input, { signal })` dostaje wyłącznie nazwę z listy i zwykły obiekt JSON do 64 000 znaków. Wejście pochodzi od modelu: przed działaniem sprawdź je własnym schematem. Zwróć `{ ok: true, value }` lub `{ ok: false, status?, error }`; Mari widzi pierwsze 2000 znaków błędu. `signal` anuluje pracę po zatrzymaniu Mari przez użytkownika albo po 5 minutach; Engine przestaje czekać, więc też zakończ pracę.
- Engine usuwa adresy data URL z `value` przed odczytem przez Mari i skraca długie odpowiedzi. Zwracaj identyfikatory i krótki tekst, nie pliki.
- Wyświetlanie listy jest tylko do odczytu. Każde wykonanie liczy się jako zmiana w Permissions mode: Plan je odrzuca, Manual czeka na akceptację użytkownika. Engine nie może pokazać podglądu ani cofnąć akcji pakietu, więc nie pokazuje karty zmiany z przyciskiem **Undo** (Cofnij). Przy trudnych do odwrócenia zmianach zapewnij własną akcję cofania. Z tego powodu Plan odrzuca również akcje tylko odczytujące.
- Wyłączenie lub usunięcie pakietu usuwa jego akcje.

`mari-actions` jest odrzucane, jeśli manifest deklaruje `capabilityApi` starsze niż 1.50.

### Capability API 1.36: osiągnięcia pakietów

Pakiet z nowym uprawnieniem `achievements` może dodawać odznaki do panelu **Achievements** (osiągnięcia) na ekranie głównym, odczytywać, czy są odblokowane, i je odblokowywać. Panel pokazuje je w sekcji z nazwą pakietu w nagłówku, za odznakami samej aplikacji Marinara Engine.

```ts
export async function activate({ api }) {
  api.registerAchievements([
    { id: "first_run", title: "First Run", description: "Ran the package once.", iconPath: "art/first-run.png" },
    {
      id: "ten_runs",
      title: "Regular",
      description: "Ran the package ten times.",
      target: 10,
      readProgress: () => runs,
    },
  ]);
  // Later, when the package decides a badge is earned:
  if (await api.runtime.achievements.unlock("first_run")) celebrate();
}
```

Ważne reguły:

- Identyfikatory otrzymują przestrzeń nazw `<packageId>.<id>`. Wbudowany identyfikator nie zawiera kropki, więc nie może dojść do kolizji. Host przyjmuje identyfikator lokalny lub z przestrzenią nazw i odrzuca każdy identyfikator, którego pakiet sam nie zarejestrował.
- `unlock(id)` zwraca po zakończeniu `true` tylko dla wywołania, które odblokowało odznakę. `isUnlocked(id)` i `list()` odczytują stan; `list()` zwraca własne odznaki pakietu wraz z postępem.
- Za zliczanie odpowiada pakiet. Odznaka z rangą ustawia `target` i funkcję zwrotną `readProgress` – oba albo żadne. Aplikacja Marinara Engine odblokowuje ją podczas tego samego przebiegu co własne odznaki z rangami, gdy licznik osiągnie cel. Przechowuj licznik w hoście trwałego zapisu. Funkcja zwrotna, która zgłosi wyjątek lub nie zakończy się w ciągu **2 sekund**, zgłasza zero, a zdarzenie trafia do dziennika. Tak jak w przypadku narzędzi, limit obejmuje wyłącznie oczekiwanie asynchroniczne: pracy synchronicznej blokującej pętlę zdarzeń nie da się przerwać.
- `iconPath` to ścieżka wewnątrz katalogu głównego zasobów pakietu, udostępniana przez trasę zasobów pakietu. Zablokowana karta nadal pokazuje kłódkę. Jeśli grafika się nie wczyta, karta używa `icon` (domyślnie `trophy`).
- `title` i `description` to wyświetlany tekst. Pakiet językowy może je zastąpić przez `capabilityAchievements.<packageId>.<id>.title` i `.description`.
- Maksymalnie **32 odznaki na pakiet**. Partia zawierająca choć jeden nieprawidłowy wpis nie rejestruje niczego.
- Dezaktywacja lub usunięcie pakietu ukrywa jego odznaki. Odblokowania zostają zapisane, tak jak w przypadku własnych odznak aplikacji Marinara Engine, i pojawiają się ponownie po powrocie pakietu.

`api.registerAchievements` i `api.runtime.achievements` są dostępne dopiero w tak nowej wersji aplikacji Marinara Engine, więc korzystający z nich pakiet deklaruje `capabilityApi` 1.36.

<a id="capability-api-135-agent-home-widgets"></a>

### Capability API 1.35: widgety Home agentów

Pakiet agenta może oferować najwyżej trzy karty w siatce widgetów Home. Engine nigdy nie umieszcza ich automatycznie: użytkownik dodaje, ukrywa i przywraca je w oknie **Home widgets** (Widgety strony głównej), gdzie są zgrupowane pod agentem, a kolejność zmienia, przeciągając je na Home. Engine odpowiada za siatkę, ramkę i układ; pakiet za zawartość karty.

Zadeklaruj slot `home-widget` razem z definicjami:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 35 },
  "kind": ["agent"],
  "permissions": ["ui"],
  "entrypoints": { "client": "client.js" },
  "contributions": {
    "slots": ["home-widget"],
    "homeWidgets": [
      {
        "id": "latest",
        "label": "Latest Posts",
        "description": "The newest posts from the feed.",
        "size": "large",
        "iconPath": "art/widget.png",
        "accent": "violet",
        "surface": "solid",
        "header": "banner"
      }
    ]
  }
}
```

- `id` to kebab-case małymi literami, najwyżej 64 znaki, unikatowy w pakiecie.
- `label` (1–80 znaków) jest tekstem w oknie **Home widgets**, a `description` (do 200) jest przekazywane karcie. Pakiet językowy może je zastąpić przez `localizations.<locale>.homeWidgets.<id>.label` i `.description`.
- `size` to `compact` lub `large`. Duży widget zajmuje więcej miejsca.
- `icon` jest nazwą ikony Engine (`activity`, `bell`, `calendar`, `chart`, `circle`, `clock`, `file`, `flame`, `heart`, `image`, `list`, `message`, `sparkles`, `star`, `zap`). `iconPath` to grafika pakietu (`gif`, `jpg`, `jpeg`, `png`, `webp`) wymieniona w `files[]`.
- `accent`, `surface` i `header` wybierają gotowe warianty prezentacji Engine.

Instalacja jest odrzucana, jeśli pakiet nie jest `agent` z uprawnieniem `ui` i punktem wejścia klienta, slot i `homeWidgets` nie występują razem, dwa widgety mają ten sam identyfikator lub `capabilityApi` jest starsze niż 1.35.

Engine montuje element klienta z `view="widget"`. Oprócz `packageId`, `packageVersion` i `localization`, `capabilityProps` zawiera:

- `widgetId`, `widgetLabel`, `widgetDescription`, `widgetIcon`, `widgetIconPath`, `widgetAccent`, `widgetSurface` i `widgetHeader`: definicję rysowanej karty, aby jedna paczka kodu obsłużyła wszystkie zadeklarowane widgety.
- `active`: `true` tylko gdy Home jest pokazane, a karta widoczna. Przy `false` wstrzymaj odpytywanie i animacje.
- `onOpenNoodle()`: otwiera własną kartę przeglądarki Home pakietu. Mimo nazwy działa dla każdego pakietu ze slotem `home-browser-tab`. Bez tej karty funkcja i `onOpenPost` nic nie robią.
- `onOpenPost(id)`: otwiera własną kartę Home na wskazanym elemencie. `id` jest ciągiem do 128 znaków; inne wartości są ignorowane. Element `view="browser"` otrzymuje `focusPostId: id` i po pokazaniu elementu powinien wywołać `onFocusPostHandled()`, by nie powtarzać ustawienia fokusu. Przejście na inną kartę usuwa oczekujący fokus.

Widget to mały widok agenta, nie jego druga kopia. Nie rozbudowuj go nadmiernie, a większe zadania kieruj do karty przeglądarki.

### Capability API 1.34: stworzenia z własnym arkuszem postaci

Stworzenie bestiariusza może mieć `sheet`: arkusz postaci z polami zestawu zasad, który może być częściowy. Walka buduje stworzenie tak samo jak członka drużyny, więc jego zdrowie, obrona, rzuty obronne, inicjatywa, szybkość i zdolności na listach pochodzą z deklaracji zestawu zasad, a stworzenie opłaca zdolności z własnych pul. Obok arkusza nie podaje wtedy `health`, `defense`, `initiativeModifier`, `speed`, `abilities` ani `saves` i nie może mieć własnych akcji bloku:

```json
{
  "capabilityApi": { "major": 1, "minor": 34 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/creatures.json"] } }
}
```

Kontrola przy instalacji czyta bajty zestawu zasad i wszystkie pliki katalogów w instalacji, dokładnie jak w 1.27. Wiersz arkusza stworzenia może mieć `_catalog: "<catalog>/<entry>"` wskazujący wpis katalogu zasilającego listę; Engine ładuje te katalogi wraz z bestiariuszem. Deklaracja wersji jest wymagana z tego samego powodu co w 1.20-1.33: nieznany klucz odrzuca cały ścisły plik katalogu, więc pakiet deklaruje 1.34. Bez uprawnień.

### Capability API 1.33: wyzwalacze reakcji

`mechanics.reaction` wpisu katalogu może być obiektem zamiast `true`. `on` określa zdarzenie wyzwalające reakcję, `at` wskazuje cel reakcji, a `cancels` całkowicie uniemożliwia wykonanie oczekującej akcji:

```json
{
  "capabilityApi": { "major": 1, "minor": 33 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

`on` to `aimed` (przed trafieniem posiadacza wpisu) lub `harmed` (po doznaniu obrażeń). Ustawienie `on` dodaje wpis do menu reakcji dla tego zdarzenia. `at` to `source`, automatycznie wybierające sprawcę, lub `chosen`, zachowujące własne cele wpisu. Tylko wpis `aimed` może używać `cancel`: minionego zdarzenia nie można odwołać. Koszt anulowanej akcji pozostaje wydany, bo opłacono ją, zanim kogokolwiek poproszono o reakcję.

`"reaction": true` oznacza jedynie, że wpis nie jest używany we własnej turze posiadacza. To za mało informacji, aby go zaoferować, więc nie pojawia się w żadnym menu i nie wymaga nowszej wersji. Forma obiektowa wymaga deklaracji wersji z tego samego powodu co w 1.20-1.32: Engine nieczytający obiektu odrzuca cały ścisły katalog, więc pakiet deklaruje 1.33. Bez uprawnień.

### Capability API 1.32: broń ograniczająca własne uderzenia

Źródło ataku może deklarować `strikesCappedBy`, logiczną kolumnę własnej listy. Wiersz z zaznaczoną kolumną otrzymuje jedno uderzenie niezależnie od liczby `strikes` przyznawanej przez listę, więc broń strzelająca raz pozostaje przy jednym strzale, gdy reszta listy uderza tyle razy, ile mówi arkusz. Służy to zasadzie Loading z SRD 5.1: "you can fire only one piece of ammunition when you use an action, bonus action, or reaction to fire it, regardless of the number of attacks you can normally make."

```json
{
  "capabilityApi": { "major": 1, "minor": 32 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Wymaga towarzyszącego `strikes`; bez niego jest odrzucane, bo lista dająca jedno uderzenie za każde wydanie zasobów już ogranicza każdy wiersz do jednego uderzenia. Deklaracja wersji jest wymagana z tego samego powodu co w 1.20-1.31: nieznany klucz odrzuca cały plik zasad, więc pakiet deklaruje 1.32. Bez uprawnień.

### Capability API 1.31: integracje generowania hosta

Pakiety serwerowe mogą używać `api.runtime.integrations` do bieżących usług LLM, obrazów i wideo Engine. Zadeklaruj API 1.31 w manifeście i sprawdź dostępność hosta integracji podczas aktywacji. Starszy Engine odrzuca wymaganie przed aktywacją. Operacje dostawcy wymagają `network`; zapis, przygotowanie i usuwanie multimediów wymagają `storage`.

- `llm.createProvider(...)` przyjmuje ustawienia połączeń fabryki Engine, w tym własne parametry żądań i nagłówki. Zwrócony dostawca obsługuje `chat`, `chatComplete`, `embed`, `maxContextValue` i `maxTokensOverrideValue`, bez właściwości danych uwierzytelniających.
- `llm.localSidecar()` zwraca lokalnego dostawcę sidecar hosta przez tę samą fasadę.
- `llm.withFallback(...)` opakowuje dostawcę utworzonego przez ten sam host pakietu, zachowując dopuszczanie, powiadomienia zastępcze i wybór dostawcy Engine.
- `images.generate(...)` i `videos.generate(...)` korzystają z bieżących implementacji Engine, anulowania, logowania żądań, kontroli sieci i kolejek mediów. Przekazuj `signal` wywołującego i UI `debugMode`, jeśli są dostępne. Od wersji 1.816 pole `animation` w żądaniu obrazu prosi o zapętlony GIF (zobacz [Capability API 1.816](#capability-api-1816-animated-gif-images)).
- `images.save`, `images.remove`, `images.stage` i `images.sweepStaged` używają bezpiecznych zapisów galerii i cyklu plików tymczasowych. `videos.save` i `videos.remove` korzystają ze ścieżki przechowywania wideo. `images.resolveNovelAiRequestSize` używa normalizacji rozmiaru NovelAI hosta. Normalizacja czasu wideo i publicznego wysyłania referencji jest dostępna jako `videos.resolveDuration` i `videos.resolveReferenceUpload`.
- `speech.transcribe(audio, { filename, mimeType, signal })` wysyła nagrany dźwięk do serwera zamiany mowy na tekst ustawionego przez użytkownika w ustawieniach zadania **Dictation** w panelu **Connections** i zwraca transkrypcję albo `null`, gdy ten serwer jest wyłączony – wtedy pakiet korzysta dalej z własnej transkrypcji. Stosuje politykę adresów URL hosta (`STT_LOCAL_URLS_ENABLED`) oraz limity rozmiaru i czasu, a zapisanego klucza nigdy nie ujawnia. `speech` jest opcjonalne i nie wymaga nowszego API możliwości: sprawdź `typeof api.runtime.integrations?.speech?.transcribe === "function"`, a w starszym Engine użyj rozwiązania zastępczego.

Typy żądań/wyników eksportuje `@marinara-engine/shared`. Budowanie promptów i orkiestrację pakietu zachowaj w nim; dla operacji dostawcy używaj tych punktów hosta zamiast kopiować usługi Engine. Czyste funkcje pomocnicze i typy nadal można dołączać do pakietu.

<a id="capability-api-1881-what-a-video-connection-makes"></a>

### Capability API 1.881: co tworzy połączenie wideo

Pakiet, który animuje zapisany obraz z Global gallery za pomocą `api.runtime.integrations.videos.animateGalleryImage`, sam pisze prompt. `api.runtime.integrations.videos.describe(connectionId)` podaje mu, do czego ma ten prompt dopasować. Metoda przyjmuje identyfikator zapisanego połączenia wideo i zwraca obietnicę obiektu z tymi polami:

- `minSeconds` i `maxSeconds`: długość najkrótszego i najdłuższego klipu w pełnych sekundach. Takie długości dostaje `animateGalleryImage`, gdy prosi o 1 sekundę i gdy prosi o 60 sekund. Długość pomiędzy nimi nadal może się zmienić na najbliższą, jaką oferuje model. Obie wartości są równe, gdy usługa tworzy z obrazu klipy tylko jednej długości.
- `promptMaxLength`: największa liczba znaków promptu, jaka dociera do usługi. Dłuższy prompt Engine skraca, a `animateGalleryImage` odrzuca prompt dłuższy niż 20 000 znaków.
- `startsFromPicture`: `false`, gdy klip nie zaczyna się od obrazu. Może być tak, że model nie przyjmuje obrazu lub używa go tylko jako obrazu referencyjnego, albo że workflow ComfyUI lub SwarmUI nie ma na niego miejsca. Opisz wtedy w prompcie całą scenę.
- `instructions`: **Video prompting instructions** (instrukcje promptów wideo) wpisane przez użytkownika w tym połączeniu albo `""`. Są przeznaczone dla modelu, który pisze prompt, więc przekaż je temu modelowi i nie kopiuj ich do promptu.

Metoda wymaga tylko uprawnienia `network`: nie otwiera żadnego obrazu, a może zapytać usługę OpenRouter lub Atlas Cloud, co przyjmuje model. Odrzuca połączenie, którego nie ma albo które nie służy do wideo, tak jak robi to `animateGalleryImage`. Klucz, adres i model pozostają w Engine.

Niektóre usługi, na przykład NanoGPT, nie informują Engine, jak długie mogą być ich klipy. Wtedy `maxSeconds` wynosi 60, bo to największa długość, o jaką prosi Engine, a klip może być krótszy.

Wywołuj tę metodę przed napisaniem każdego promptu, bo użytkownik może w każdej chwili zmienić połączenie. Starsze wersje Engine jej nie mają, więc sprawdź `typeof api.runtime.integrations?.videos.describe === "function"`, a w razie jej braku wybierz długość samodzielnie. Pakiet nie musi deklarować wersji 1.881.

<a id="package-audio"></a>

### Dźwięk pakietu

Od wersji **1.381** API możliwości `__MARINARA_HOST__.services.audio` udostępnia odtwarzanie i wybór
zasobów po stronie aplikacji Marinara Engine. Zadeklaruj tę wersję podrzędną w manifeście pakietu i aktualizuj
aplikację Marinara Engine razem z pakietem. Mowa pozostaje w `services.tts`; muzyka i efekty dźwiękowe
korzystają z `services.audio`.
Od wersji 1.381 `services.tts.ttsService.speakSequence(requests, id?, options?)` przyjmuje
`options.audioConnectionId`, stosując wybrane połączenie mowy do każdego fragmentu z zachowaniem
głosu określonego w danym żądaniu. Pozostaw tę opcję niezdefiniowaną, żeby użyć zwykłego ustawienia
domyślnego, albo przekaż `""`, żeby jawnie użyć dawnych ustawień TTS.
Jeśli `audioConnectionId` jest nieznany albo wskazuje połączenie usunięte, objęte kwarantanną lub inne
niż połączenie mowy, silnik go ignoruje i stosuje zwykłą kolejność wyboru: zapisane połączenie mowy,
następnie połączenie domyślne/zapasowe, a na końcu dawne ustawienia. Jeśli samo zapisane połączenie
mowy jest niedostępne, odtwarzanie jest odrzucane zamiast korzystać z innego połączenia. Pakiety
wymagające konkretnego połączenia powinny sprawdzać zapisany identyfikator przed odtwarzaniem.

Jak tworzyć klipy głosowe, zanim ich kwestie zostaną odtworzone, opisuje [Capability API 1.835](#capability-api-1835-prepare-voice-clips-ahead).

Jak oczyścić tekst kwestii tak jak funkcja Speak, zanim odtworzysz jej głos, opisuje [Capability API 1.858](#capability-api-1858-clean-speech-text-the-way-speak-does).

- `createPlayer()` zwraca niezależny odtwarzacz z metodami `unlock()`, `playMusic(tag, assets?)`,
  `stopMusic(immediate?)`, `playSfx(tag, assets?, loopCount?)`, `setVolumes({ music, sfx })`,
  `setMuted(boolean)` i `dispose()`. Głośność mieści się w zakresie od 0 do 1. `assets` to rekord
  indeksowany tagiem, którego wpisy mają postać `{ path: string, url?: string }`; ścieżki korzystają
  z istniejącego serwera zasobów Game, a `url` może wskazywać zasób pakietu. Odtwarzanie używa
  mechanizmów płynnych przejść, ponawiania automatycznego odtwarzania i puli efektów dźwiękowych
  aplikacji Marinara Engine. Przy uruchamianiu dźwięku wywołaj `unlock()` bezpośrednio w obsłudze
  gestu użytkownika; zasady automatycznego odtwarzania w przeglądarce nadal obowiązują.
- Utrzymuj jeden odtwarzacz dla zamontowanego widoku pakietu i wywołuj `dispose()` przy odmontowaniu.
  Zwolnienie na stałe zatrzymuje dźwięk tego odtwarzacza, zwalnia jego kontekst i nasłuchy gestów oraz
  sprawia, że kolejne wywołania nie mają skutku. Nie zatrzymuje odtwarzacza Game ani innego pakietu.
  Utwórz nowy odtwarzacz przy ponownym zamontowaniu widoku.
- `getAssetManifest()` pobiera `/api/game-assets/manifest` przez klienta API aplikacji Marinara Engine
  i zwraca `{ scannedAt, count, assets, byCategory }`. Każdy zasób ma pola `tag`, `category`,
  `subcategory`, `name`, `path` i `ext`. Przekaż `manifest.assets` do odtwarzania; w razie potrzeby
  pobierz manifest ponownie po dodaniu wygenerowanych zasobów.
- `selectDefaultMusic(cue, manifest, { currentTag?, genre? }?)` zwraca istniejący tag muzyki albo `null`.
  Wskazówki to `home`, `combat`, `boss`, `happy`, `tense`, `sad` i `bond`. Funkcja używa mechanizmu
  oceny muzyki Game i wyłącznie biblioteki opartej na stanach; pomija utwory obszarów/poziomów innej
  gry Game oraz wygenerowane utwory kontekstu pakietu. Przekaż bieżący tag, żeby zachować pasującą
  muzykę. Wybieraj ponownie przy zmianie wskazówki, a nie głośności. Wbudowane wskazówki mogą
  wskazywać ten sam utwór: ta funkcja nie generuje muzyki ani nie gwarantuje osobnej kompozycji
  dla każdego nastroju.

Od wersji **1.857** API możliwości `registerMusicSource(packageId, source)` pozwala pakietowi samemu być
odtwarzaczem muzyki, a nie tylko odtwarzać klipy. Aplikacja Marinara Engine pokazuje to źródło w selektorze
źródła muzyki jako `package:<id>`, gdzie `<id>` jest też nazwą szablonu promptu Music DJ tego pakietu
w ustawieniach agenta Music DJ. Music DJ działa wtedy bez narzędzi Spotify ani YouTube i przekazuje każdą
intencję `local_music_control` do `source.play(intent)`; w trybie Game mode silnik wywołuje
`source.setScene({ state, tier })` przy każdej zmianie sceny. Źródło to obiekt
`{ id, label, play(intent), stop() }` z opcjonalnymi metodami `setVolume(v)`, `setMuted(m)`,
`setActive(active, chatId?)` i `setScene(scene)`. Pakiet zarządza dźwiękiem i stanem odtwarzacza; silnik
tylko pokazuje wspólny mini odtwarzacz i przekazuje dalej wybory użytkownika. `registerMusicSource` zwraca
funkcję wyrejestrowującą źródło; ponowna rejestracja tego samego identyfikatora przez ten sam pakiet
zastępuje źródło, a rejestracja go przez inny pakiet zostaje odrzucona. Gdy użytkownik wyłączy odtwarzacz
albo wybierze inne źródło, silnik wywołuje `setActive(false)`, a potem `stop()`. Wyjątek zgłoszony przez
metodę źródła jest zapisywany w dzienniku, a nie przekazywany dalej. Starsze wersje aplikacji
Marinara Engine nie mają tej funkcji, więc przed wywołaniem sprawdź jej istnienie.

Wygenerowany wynik `{ tag, path }` zwrócony przez aplikację Marinara Engine odtwórz przez
`player.playMusic(tag, { [tag]: { path } })`. Generowanie i wybór dostawcy pozostają po stronie serwera;
pakiety nie mogą powielać żądań do dostawców ani uzyskiwać dostępu do zapisanych danych uwierzytelniających.
Do opcjonalnego generowania muzyki i efektów używaj endpointu generowania aplikacji Marinara Engine,
a klucze wygenerowanych kontekstów rozdzielaj dla każdego świata pakietu i każdej wskazówki. Przy awarii
lub niedostępności wygenerowanego utworu można skorzystać z `selectDefaultMusic`.

### Capability API 1.341: usługi uruchomieniowe hosta i współdzielone biblioteki serwera

Serwer pakietu, który dołącza własną kopię usługi silnika, uruchamia jej drugą instancję z osobnym stanem:
własnym połączeniem Intiface, własnym dopuszczaniem żądań do połączeń, własną kolejką metadanych czatu i własnym rejestrem usług.
Capability API 1.341 dodaje elementy `api.runtime`, które sięgają do działających instancji silnika, oraz pozwala
serwerom pakietów korzystać z kilku bibliotek silnika zamiast dołączać ich kopie. Każdy nowy element w
`CapabilityRuntimeHost` jest opcjonalny, więc przed użyciem sprawdź, czy istnieje.

- `runtime.services.get(key)` zwraca usługę zarejestrowaną przez pakiet za pomocą `api.registerService` albo `null`,
  gdy jej nie ma lub trwa generowanie we współdzielonym pokoju. Czyta rejestr silnika, więc każdy pakiet widzi tę samą usługę.
  Klucze `agent-runtime:` i `mari-actions:` zawsze zwracają `null`; odczytuje je tylko silnik.
  Metoda zwraca też `null` dla usługi zarejestrowanej z `hostOnly` (Capability API 1.388), dla każdego pakietu, także jej właściciela.
- `runtime.commands.parse(content)`, `strip(content)` i `instructions()` odczytują komendy rozmowy zgodnie ze
  składnią silnika i zarejestrowanymi znacznikami wszystkich pakietów.
- `runtime.logger.isLevelEnabled(level)` informuje, czy logger silnika zapisuje obecnie dany poziom.
- `runtime.persistence.patchChatMetadata(chatId, patch, { touchUpdatedAt })` to kolejkowana aktualizacja metadanych
  silnika: jedna kolejka na czat, wspólna z zapisami silnika, ochroną współdzielonego pokoju i numerami porządkowymi zapisów.
  Klucze z aktualizacji zastępują te klucze, a pozostałe pozostają bez zmian. `patch` może być funkcją bieżących metadanych.
  Wewnątrz `withChatLock` dla tego samego czatu wykonuje się w ramach tej blokady: aktualizacje wykonują się pojedynczo, a każda odczytuje wynik poprzedniej. Blokada kończy się po zakończeniu wszystkich aktualizacji. Aktualizacja, na którą czeka funkcja trwającej aktualizacji (na przykład `await wardrobe.setActive(...)`), jest zapisywana przed zapisem tej funkcji, więc zwracaj tylko zmienione klucze. Aktualizacja uruchomiona tam bez `await` nie ma gwarantowanej kolejności względem tego zapisu, więc na nią poczekaj. Tak jak `updateChatMetadata`,
  odrzuca nowe odwołanie do obrazu z Global gallery, który już nie istnieje.
- `runtime.persistence.appendMessages(chatId, messages)` dodaje wiadomości, każdą z pierwszym swipe'em, w jednej
  partii i je zwraca. `createChatNote` i `createChatInfluence` dodają notatkę lub jednorazowy wpływ z rozmowy do
  powiązanego z nią czatu w trybie Roleplay. Te cztery elementy zapisu wymagają `chat-write`.
- `runtime.persistence.updateCharacterStatus(chatId, characterId, { status, activity, duration })` stosuje
  `[schedule_update]` tak jak silnik po odpowiedzi w trybie Conversation: tymczasowy status na karcie postaci,
  który postać pokazuje w każdym czacie do czasu jego wygaśnięcia. `status` to `online`, `idle`, `dnd` lub `offline`, `activity`
  ma najwyżej 500 znaków i wymagane jest przynajmniej jedno z tych dwóch pól. `duration` zapisuje się tak jak w komendzie (`2h`,
  `30m`); bez czasu trwania lub gdy nie da się go odczytać, status trwa 60 minut i nigdy dłużej niż tydzień. Metoda zwraca
  `{ status, activity, expiresAt }` lub `null`, gdy nic się nie zmieniło: status ustawiony ręcznie przez użytkownika pozostaje bez zmian,
  a współdzielony pokój zachowuje własne rutyny. Odrzuca nieprawidłową aktualizację, czat inny niż w trybie Conversation
  i postać, której nie ma w czacie, i wymaga `chat-write`. Dodano ją do API możliwości 1.341 po
  wydaniu pierwszych wersji silnika zgłaszających 1.341, więc sprawdź `typeof api.runtime.persistence.updateCharacterStatus === "function"` i
  pomiń zmianę statusu, gdy metody brakuje.
- `runtime.integrations.admission` to dopuszczanie żądań do połączeń przez silnik, więc zadania pakietu w tle czekają
  na własne żądania użytkownika w tym samym połączeniu. `withProvider(provider, connectionId, mode)` opakowuje dostawcę
  utworzonego przez integracje tego samego pakietu, `run(connectionId, mode, operation)` wykonuje jedną próbę,
  `tryBackground(connectionId)` zajmuje miejsce dla zadania w tle, gdy połączenie jest bezczynne, a `isFailure(error)`
  rozpoznaje błędy zajętości i odrzucenia przez silnik. Nie wymaga uprawnienia, bo tylko rezerwuje miejsca.
- `runtime.integrations.haptics` (`status`, `connect`, `executeCommand`) korzysta z jednego połączenia silnika z
  Intiface Central. Wymaga `network`.
- `runtime.integrations.spotify` (`commandsAvailable`, `playSong`) korzysta z konta Spotify agenta Music DJ.
  `playSong` odrzuca wywołanie z `ConversationSpotifyCommandError`; kody `spotify_unavailable` i
  `missing_playback_scope` oznaczają, że Spotify nie jest skonfigurowane, więc pomiń komendę bez komunikatu. Wymaga `network`.
- `runtime.integrations.speech.transcribeLocal(wav)` transkrybuje nagranie PCM WAV za pomocą modelu Local Whisper
  pobranego w **Connections** i odrzuca wywołanie z komunikatem silnika, jeśli model nie jest pobrany. Wymaga `network`.
- `runtime.integrations.images.addToChatGallery(input)` umieszcza obraz zapisany przez `images.save` w galerii czatu,
  a `images.persistToEntityGalleries(input)` umieszcza go w galeriach przedstawionych na nim postaci i person,
  tak jak obrazy wygenerowane przez silnik. Oba wymagają `storage`.

**Nigdy kopia dołączona do pakietu.** Gdy brakuje któregoś z tych elementów, pakiet zgłasza, że funkcja wymaga nowszej
aplikacji Marinara Engine. Nigdy nie sięga zastępczo po dołączoną do pakietu kopię stanowej usługi silnika, takiej jak
rejestr dostawców, lokalny sidecar, dopuszczanie żądań do połączeń, haptyka, Spotify, logger, rejestr czy kolejka zapisu,
bo druga kopia rozdziela stan, który silnik utrzymuje w jednym miejscu. Czyste funkcje pomocnicze i typy nadal można dołączać do pakietu.

**Współdzielone biblioteki serwera.** Serwer pakietu może nie dołączać `zod`, `adm-zip`, `dotenv`, `nanoid` i
`jsonrepair`, a zamiast tego importować je po nazwie, tak jak już może robić z `@huggingface/transformers`,
`onnxruntime-node`, `onnxruntime-web`, `sharp`, `pino`, `pino-pretty` i `undici`. Silnik tworzy zarządzane dowiązania
w zarządzanej przez hosta kopii uruchomieniowej każdego pakietu, rozwiązując zadeklarowane zależności swojego serwera
za pomocą mechanizmu rozwiązywania pakietów Node. Działa to z zależnościami bezpośrednimi, przeniesionymi wyżej w drzewie
oraz częściowo przeniesionymi wyżej, także gdy `DATA_DIR` znajduje się poza kopią repozytorium silnika.
Zod jest wyjątkiem zgodności: import `zod` w pakiecie rozwiązuje się na pełną zależność `zod-v3`,
z eksportami domyślnymi, nazwanymi, CommonJS oraz eksportami podścieżek. Importy innych bibliotek wskazują
na tę samą instancję modułu, której używa silnik. Własne importy `zod` silnika nadal wskazują na natywny Zod 4.
Wymienione nazwy pozostają bezpośrednimi zależnościami produkcyjnymi `packages/server`. Zarządzane migawki dowiązują
zadeklarowane zależności; niezadeklarowane zależności pośrednie, takie jak `ws`, nie należą do kontraktu bibliotek
współdzielonych. Brakujące biblioteki opcjonalne są pomijane, a zainstalowane narzędzia deweloperskie pozostają dostępne.
Brakujący lub niezgodny alias Zod 3 powoduje jawne niepowodzenie aktywacji, zamiast pozwolić pakietowi po cichu
wczytać natywny Zod 4. Niepowodzenia konfiguracji zależności hosta zachowują żądaną wersję pakietu i metadane wycofania;
po naprawieniu zależności silnika można ponowić aktywację bez ponownej instalacji pakietu.
System Windows używa dla tych dowiązań połączeń katalogów; instalacje ze źródeł i przez program uruchamiający,
Android i Termux oraz oba obrazy Docker używają tego samego kontraktu rozwiązywania zależności. Starsze współdzielone
dowiązania danych są odświeżane, gdy fizyczny folder zależności serwera jest dostępny. Istniejące rzeczywiste foldery
pozostają nietknięte, a nowe kopie uruchomieniowe rozwiązują swoje zależności niezależnie od tego starszego dowiązania
danych. Własne zadeklarowane drzewo zależności dołączonych do pakietu pozostaje nienaruszone.

Przy uruchamianiu starsze pakiety API-1 wyłączone przez znane błędy migracji Zod są ponownie sprawdzane przez zwykłe
mechanizmy kontroli zgodności i integralności plików. Dzięki temu naprawiony silnik może przywrócić działanie instalacji,
która wcześniej uległa awarii, bez usuwania jej map ani innych danych pakietu. Pakiety z innymi komunikatami błędów
pozostają wyłączone. Historyczne wpisy rejestru zapisują tylko komunikaty błędów, więc odzyskiwanie rozpoznaje dokładne
starsze błędy `innerType` i zagnieżdżonego `curve`.

**Deklarowanie.** Pakiet korzystający z któregokolwiek z tych elementów deklaruje `schemaVersion: 2`,
`capabilityApi: { major: 1, minor: 341 }` i `builtAgainst` oraz zachowuje swój zakres `engine`. Manifest
`schemaVersion: 1` nigdy nie jest sprawdzany względem API możliwości, więc przechodzi na wersję 2. Engine sprawdza API
możliwości, a nie wersję aplikacji Engine: silnik bez tych elementów odmawia instalacji lub aktualizacji
("Package requires capability API 1.341; this Engine supports ..."), pomija pakiet na liście aktualizacji i pozostawia
zainstalowaną wersję działającą.
