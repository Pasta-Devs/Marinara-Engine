# Repozytoria agentów i rozszerzenia zewnętrzne

Marinara instaluje oficjalnych agentów z zaufanego katalogu. Ten przewodnik opisuje pozostałe źródła: pliki agentów od innych osób, repozytoria agentów i zestawów zasad Game mode w serwisie GitHub oraz rozszerzenia od innych twórców. Wszystkie te źródła są wyłączone, dopóki nie zezwolisz na ich używanie, bo uruchamiają prompty lub kod, których nikt nie sprawdził.

<a id="how-installed-agent-packages-are-kept"></a>

## Przechowywanie zainstalowanych pakietów agentów

Opcjonalnych agentów od twórców aplikacji zainstalujesz w aplikacji: **Agents → Agent organizer** (Agenci, Agent organizer). Marinara wybiera katalog [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) pasujący do swojej głównej wersji.

- **Aktualizacje:** Marinara pyta przed pobraniem nowej wersji zainstalowanego pakietu. **Nie teraz** zachowuje bieżącą wersję, a przycisk **Aktualizuj** w panelu Agent organizer możesz kliknąć później. Nowa instalacja nie ma żadnych pakietów.
- **Lokalizacja pakietów:** `DATA_DIR/capability-packages`. Wolumeny Docker, niestandardowe foldery danych, kopie zapasowe i zwykłe aktualizacje je zachowują. Dotyczy to aplikacji desktopowej, kontenerów Docker i środowiska Termux. Przeglądarka na innym urządzeniu, na przykład Safari na iPhonie, korzysta z pakietów tej aplikacji Marinara, którą otwiera. Gdy [aplikacja na iPhone'a i iPada](../installation/iphone-app.md) działa samodzielnie, uruchamia tylko pakiety z oficjalnego katalogu pobrane na tym urządzeniu.
- **Miejsce na dysku:** Marinara zachowuje bieżącą i poprzednią wersję każdego pakietu, a usuwa starsze wersje i tymczasowe kopie w `DATA_DIR/capability-runtime-snapshots`. Dane pakietów nigdy nie są usuwane.
- **Bez dostępu do sieci:** Zainstalowane pakiety nadal działają w swojej wersji, gdy serwis GitHub jest nieosiągalny, aktualizacja zostanie odrzucona lub weryfikacja się nie powiedzie.

Przed instalacją agenta sprawdź wymagane pakiety w sekcji **Content packs** (Pakiety zawartości) i łączny rozmiar plików do pobrania w polu **Size** (Rozmiar). Aby później dodać opcjonalny pakiet, kliknij **Download pack** (Pobierz pakiet) na stronie agenta. Jeśli pobieranie się zatrzyma, spróbuj ponownie. Marinara użyje już sprawdzonych plików. Opcja **Remove pack** (Usuń pakiet) usuwa pakiet u wszystkich osób korzystających z tego silnika. Zapisy gry pozostają na miejscu.

<a id="allow-custom-agent-imports"></a>

## Zezwalanie na import własnych agentów

Zewnętrzne pliki, foldery i repozytoria agentów są zablokowane. Aby na nie zezwolić, włącz **Allow custom agent imports** (Zezwalaj na import własnych agentów) w **Settings → Advanced → Danger zone** (Ustawienia, Zaawansowane, Strefa niebezpieczna). Nie wymaga to zmiennej środowiskowej. Do tego czasu kontrolki importu pozostają nieaktywne.

Każdy import najpierw pokazuje możliwości, o które prosi agent, a każde uprawnienie wymaga twojej zgody. Wyłączenie przełącznika zatrzymuje importowanych agentów. Nie wpływa na agentów utworzonych w aplikacji Marinara Engine ani na oficjalne pakiety. Kroki importu i informacje o tym, co Marinara usuwa z importowanego agenta, znajdziesz w sekcji [Import i eksport agentów](custom-agents.md#import-and-export-agents).

<a id="add-a-custom-agent-repository"></a>

## Dodawanie własnego repozytorium agentów

Repozytoria są domyślnie wyłączone, bo ich prompty i narzędzia nie zostały sprawdzone.

1. Na komputerze, na którym działa Marinara, ustaw `ENABLE_CUSTOM_AGENT_REPOS=true` w `.env`. Zobacz [Edycja pliku .env](../CONFIGURATION.md#edit-the-env-file).
2. Włącz **Allow custom agent imports** w **Settings → Advanced → Danger zone**.
3. Otwórz **Agents → Agent organizer → Custom sources** (Agenci, Agent organizer, Własne źródła) i wpisz adres publicznego repozytorium w serwisie GitHub. Akceptowane są tylko adresy URL głównego katalogu repozytorium w serwisie GitHub.
4. Sprawdź podgląd i potwierdź dodanie źródła.

Synchronizacja jest ręczna. Marinara nigdy nie klonuje repozytoriów ani nie sprawdza ich w tle. Wprowadzenie późniejszych zmian ze źródła również wymaga twojego potwierdzenia.

### Co może zawierać repozytorium

Repozytorium może zawierać agentów, zestawy zasad Game mode albo jedno i drugie. W jego katalogu głównym:

- `agents.json` to tablica w formacie agentów do pobrania:

  ```json
  [
    {
      "id": "continuity-helper",
      "name": "Continuity Helper",
      "description": "Checks recent turns for contradictions.",
      "phase": "post_processing",
      "enabledByDefault": false,
      "category": "writer",
      "defaultPromptTemplate": "Check {{messages}} for continuity errors."
    }
  ]
  ```

- `rulesets` zawiera po jednym zestawie zasad w pliku `.json`, do 32 plików po 512 KB. Odczytywane są tylko pliki bezpośrednio w tym folderze. Podgląd pokazuje nazwę, wersję i zakres obsługiwanych zasad każdego zestawu. Tekst dla mistrza gry z zestawu zasad trafia do modelu w każdej grze, która z niego korzysta, więc instaluj tylko zestawy od osób, którym ufasz.

Importowane zestawy zasad otrzymują nazwy od właściciela repozytorium, na przykład `alice/my-5e`, więc nigdy nie zajmują oficjalnej nazwy. Zachowywana jest każda wersja, a gra korzysta z dokładnie tej wersji, na której się rozpoczęła. Jeśli ta sama wersja pojawi się z inną zawartością, Marinara zachowuje zainstalowaną i prosi, żeby zwrócić się do autora o podniesienie numeru wersji. Plik, którego Marinara nie potrafi odczytać, pojawia się na liście z podaną przyczyną i zostaje pominięty.

### Co zmienia synchronizacja

Podczas synchronizacji zdalne wartości promptów, ustawień i narzędzi zastępują wartości zarządzane przez repozytorium, pokazane w podglądzie. Twoje wybory konta i grafik pozostają lokalne. Jeśli agent zostanie usunięty z repozytorium, twoja kopia pozostaje zwykłym lokalnym agentem i traci tylko powiązanie z repozytorium. Usunięcie źródła działa tak samo na jego agentów, a jego zestawy zasad pozostają zainstalowane.

## Odczytywanie własnego ostatniego wyniku przez agenta

Własny agent może włączyć **Previous output** (Poprzedni wynik) w **Context sources** (Źródła kontekstu), żeby odczytać swój ostatni pomyślny wynik, w tym prywatne pole kontekstu JSON. Zobacz [Pozostałe ustawienia](custom-agents.md#other-settings).

<a id="allow-external-extensions"></a>

## Zezwalanie na rozszerzenia zewnętrzne

Import rozszerzeń od innych twórców wymaga dwóch zgód: `ENABLE_EXTERNAL_EXTENSIONS=true` w `.env` (zgoda operatora hosta) i **Allow third-party extension imports** (Zezwalaj na import rozszerzeń innych firm) w **Settings → Advanced → Danger zone** (twoja akceptacja). Wtedy sekcja **External extensions** (Rozszerzenia zewnętrzne) pojawia się w **Settings → Addons** (ustawienia, dodatki). Kroki, formaty plików i ryzyko związane z **Full page access** (Dostęp do całej strony) opisuje sekcja [Zezwalanie na import od innych twórców](../extending/personal-extensions.md#allow-third-party-imports).

## Powiązane przewodniki

- [Agenci: pomocnicy AI w twoich czatach](agents-overview.md)
- [Tworzenie własnych agentów](custom-agents.md)
- [Rozszerzenia osobiste](../extending/personal-extensions.md)
- [Konfiguracja serwera](../CONFIGURATION.md#privileged-apis-admin_secret)
