# Eksport i import czatów

Zapisz czat do pliku, udostępnij go jako czytelną opowieść albo wczytaj z powrotem plik czatu z aplikacji Marinara Engine lub z aplikacji SillyTavern (innego programu do czatów roleplay). Wyeksportować można jeden czat, część czatu albo wiele czatów naraz.

<a id="file-formats-you-will-see"></a>
## Formaty plików, które zobaczysz

| Format | Co to jest | Da się go zaimportować z powrotem? |
| --- | --- | --- |
| **JSONL** | JSON Lines, czyli zwykły plik tekstowy, w którym każda wiadomość zajmuje jedną linię. To domyślny format. | Tak |
| **Text** | Czytelny zapis rozmowy w pliku `.txt`. | Nie |
| **Markdown** | Czytelny plik `.md`. Zaczyna się od nazwy czatu i zakresu dat, których dotyczy, a potem przytacza każdą wiadomość pod imieniem jej autora. | Nie |
| **Story** | Sformatowana strona internetowa w pliku `.html` z imieniem i awatarem każdego autora. Otwórz ją w przeglądarce, żeby ją przeczytać, udostępnić lub wydrukować. | Nie |

Pliki **Markdown** i **Story** pomijają wiadomości systemowe oraz wiadomości ukryte przed tobą. Import czatu przyjmuje pliki **JSONL**, osobno lub spakowane w `.zip`, więc jeśli czat ma się dać później zaimportować, wyeksportuj go jako **JSONL**.

Plik **JSONL** pomija kilka adresów zapisanych razem z czatem: webhook kopii czatu w serwisie Discord, adres DeepLX, klucz DeepL, adres Intiface i folder Music DJ. Import również nigdy ich nie przenosi. Jeśli z nich korzystasz, wpisz je ponownie w **Chat Settings** (ustawienia czatu) zaimportowanego czatu.

Plik **JSONL** całego czatu zachowuje też pamięć czatu: wspomnienia Memory Recall z każdego czatu, a w czacie Roleplay także podsumowania scen, osobiste wspomnienia postaci i ustawienia Advanced Memory. Zaimportowany czat zachowuje tę pamięć niezależnie od tego, czy importujesz go do tej samej, czy do innej instalacji. Jego postacie są dopasowywane najpierw po identyfikatorze, a potem po imieniu. Plik nie zawiera wektorów wyszukiwania, więc po imporcie źródło embeddingów odbudowuje je w tle. Advanced Memory przywołuje swoje sceny od pierwszej odpowiedzi, a wspomnienia Memory Recall są przywoływane, gdy tylko ich wektory będą gotowe. Eksport zakresu pomija pamięć.

## Eksport pojedynczego czatu

1. Otwórz czat.
2. Otwórz **Chat Settings** i rozwiń sekcję **Chat Branches** (gałęzie czatu) pod **Chat Name**. Przyciski eksportu są w tej sekcji nawet wtedy, gdy czat ma tylko jedną gałąź.
3. Dotknij przycisku **JSONL**, **Text**, **Markdown** lub **Story**.

Przeglądarka pobiera plik. Zawiera on gałąź, którą właśnie oglądasz, razem z jej wiadomościami.

<a id="export-part-of-a-chat"></a>
## Eksport części czatu

Użyj **Export a range** (eksport zakresu), żeby zapisać tylko część wiadomości. Ta opcja nie jest dostępna w czatach Game.

1. W sekcji **Chat Branches** kliknij **Export a range**.
2. Kliknij pierwszą wiadomość, a potem ostatnią. Wyświetla się wskazówka "Select the first and last message to export."
3. Kliknij **Export selected** (eksport zaznaczonych).
4. W oknie **Export messages** (eksport wiadomości) sprawdź liczbę wiadomości oraz pierwszą i ostatnią wiadomość, a potem wybierz **Text**, **Markdown**, **JSONL** lub **Story**.

Marinara eksportuje wszystkie wiadomości od pierwszej do ostatniej z wybranych. Kliknij **Cancel** (anuluj), żeby przerwać bez eksportu.

<a id="export-several-chats-at-once"></a>

## Eksport wielu czatów naraz

Możesz wybrać czaty w oknie **Import / Export** (import / eksport) albo zaznaczyć je na liście.

Z okna **Import / Export**:

1. W panelu **Chats** kliknij zakładkę wybranego trybu: **CONVO**, **RP** lub **GM**. Okno pokazuje tylko czaty z tej zakładki.
2. Kliknij **Import / Export** u góry panelu. Otworzy się okno **Import / Export Chats** (import / eksport czatów).
3. Kliknij **Export**.
4. Zaznacz wybrane czaty. **Select all** (Zaznacz wszystko) zaznacza wszystkie widoczne czaty, a **Add all** (Dodaj wszystkie) przy folderze dodaje czaty z niego i jego podfolderów. Wyszukaj czaty, żeby zawęzić listę.
5. Kliknij **Export (N)** (eksport N czatów).

Z listy:

1. Kliknij **More actions** (Więcej działań, przycisk **⋯** obok menu sortowania), a potem **Select chats** (Zaznacz).
2. Kliknij każdy wybrany czat. Pasek na dole pokazuje ich liczbę, na przykład "3 selected".
3. Kliknij **Export** na pasku.

W obu przypadkach przeglądarka pobiera plik `.zip` z jednym plikiem **JSONL** na czat. Eksport zbiorczy zawsze używa **JSONL**. Pasek zaznaczenia pozwala też usuwać i przenosić czaty oraz stosować do nich profil: zobacz [Zaznaczanie wielu czatów](managing-chats.md#selecting-multiple-chats).

<a id="import-a-chat-as-a-new-chat"></a>

## Import czatu jako nowego czatu

Tworzy to nowe czaty z plików `.jsonl` zapisanych przez aplikację Marinara lub wyeksportowanych z aplikacji SillyTavern albo z zawierającego je pliku `.zip`, na przykład z eksportu zbiorczego.

1. W panelu **Chats** kliknij **Import / Export** u góry panelu. Otworzy się okno **Import / Export Chats**.
2. Kliknij **Import**.
3. Upuść jeden lub więcej plików na okno albo kliknij je, żeby wybrać pliki. Każdy plik może być czatem `.jsonl` lub archiwum `.zip` z czatami `.jsonl`.

Okno samo się zamyka, a komunikat mówi, co zaimportowano. Następnie Marinara przełącza się na zakładkę trybu zaimportowanego czatu i go otwiera. Przy kilku plikach otwiera ostatni. Okno pozostaje otwarte z listą, gdy import pliku się nie udał albo gdy czat wymaga twojej uwagi, na przykład dlatego, że jego persony nie ma w bibliotece.

Eksport z aplikacji Marinara zachowuje swój tryb. Plik z aplikacji SillyTavern staje się czatem Roleplay. Czat, którego plik podaje imię postaci, zostaje powiązany z postacią o tym imieniu w twojej bibliotece. Więcej o plikach z aplikacji SillyTavern znajdziesz w przewodniku [Import z SillyTavern](../data/importing-from-sillytavern.md).

Jeśli się nie uda: okno pokazuje przyczynę obok pliku. Przy archiwum `.zip` bez pliku `.jsonl` w środku pojawia się "No importable files were found inside that ZIP archive."

<a id="import-a-chat-as-a-new-branch"></a>

## Import czatu jako nowej gałęzi

W ten sposób plik `.jsonl` trafia do istniejącego czatu jako nowa gałąź. Zobacz [Gałęzie czatu](branches.md).

1. Otwórz czat, do którego ma trafić gałąź.
2. Otwórz **Chat Settings**, rozwiń sekcję **Chat Branches** i kliknij **Import**.
3. Wybierz jeden plik `.jsonl` wyeksportowany z aplikacji SillyTavern lub Marinara.

Pojawia się komunikat "Imported N messages as a new branch", a Marinara przełącza się na nową gałąź. Dołącza ona do grupy gałęzi czatu. Gałąź przejmuje z otwartego czatu postacie, personę, połączenie i preset promptu.

Jeśli się nie uda: komunikat **Import failed** (import nie powiódł się) podaje przyczynę.

## Dołączanie toku rozumowania i prywatnych notatek do eksportów

Dwa ustawienia decydują o tym, czy ukryty tekst trafia do plików eksportu. Oba są przełącznikami w sekcji **Settings → Advanced → Message Tools** (ustawienia, zaawansowane, narzędzia wiadomości) i oba są domyślnie wyłączone. Działają przy eksporcie pojedynczego czatu i przy eksporcie do pliku `.zip`.

| Ustawienie | Gdy jest włączone |
| --- | --- |
| **Include reasoning in exports** (dołączanie toku rozumowania do eksportów) | Dodaje zapisany tok myślenia modelu do każdego formatu. W plikach **Markdown** i **Story** trafia on do zwijanej sekcji **Thinking** (myślenie) pod wiadomością. |
| **Include private notes in exports** (dołączanie prywatnych notatek do eksportów) | Dodaje twoje prywatne notatki przy wiadomościach do eksportów **JSONL** i **Text**. |

> **Ostrzeżenie:** Zanim udostępnisz zapis rozmowy, zostaw oba ustawienia wyłączone. Ukryty tok rozumowania i prywatne notatki mogą zawierać rzeczy, których nie zamierzasz nikomu wysyłać.

## Powiązane przewodniki

- [Gałęzie czatu](branches.md): sekcja **Chat Branches** i jej przyciski eksportu.
- [Zarządzanie listą czatów](managing-chats.md): zaznaczanie, przenoszenie i usuwanie wielu czatów.
- [Import z SillyTavern](../data/importing-from-sillytavern.md): przenoszenie czatów, postaci i innych danych z aplikacji SillyTavern.
- [Kopie zapasowe i przywracanie aplikacji Marinara](../data/backup-and-restore.md): zapis wszystkich danych naraz.
