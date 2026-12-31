# Game Mode: prowadzenie gry jako DM

Możesz prowadzić grę samodzielnie zamiast zostawiać historię AI. Piszesz sceny i decydujesz, co się wydarzy. Mistrz gry AI (GM) przedstawia twoje sceny na ekranie i zajmuje się zasadami, rzutami kośćmi, arkuszami postaci i walkami. W grze współdzielonej rolę DM pełni gospodarz.

<a id="choose-who-runs-the-game"></a>
## Wybierz, kto prowadzi grę

W kreatorze konfiguracji krok **Drużyna** zawiera ustawienie **Who runs the game** (kto prowadzi grę):

| Wybór | Co robisz | Co robi AI |
| ------------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| **Mistrz gry AI** | Grasz swoją postacią. | Prowadzi historię, pilnuje zasad i rozgrywa walki. To opcja domyślna. |
| **Co-DM** | Grasz, a także kierujesz historią: mówisz postaci GM, co dzieje się dalej i kiedy zaczynają się walki. | Zajmuje się zasadami, rzutami kośćmi i arkuszami oraz stosuje się do twoich wskazówek. |
| **You are the DM** (ty prowadzisz grę) | Piszesz sceny. Nie masz własnej postaci w historii. | Przedstawia twoje sceny na ekranie i zajmuje się zasadami, rzutami kośćmi, arkuszami, walkami i reakcjami drużyny. |

Po wybraniu **Co-DM** lub **You are the DM** pojawiają się jeszcze dwa ustawienia:

- **The AI can start fights too** (AI też może rozpoczynać walki): gdy ta opcja jest wyłączona, walka zaczyna się tylko na twoje polecenie.
- **The AI plays the party's reactions** (AI odgrywa reakcje drużyny; tylko przy **You are the DM**): po twojej scenie członkowie drużyny, którymi nie steruje żaden gracz, reagują zgodnie ze swoją rolą. Gdy ta opcja jest wyłączona, mówią tylko to, co dla nich napiszesz.

Możesz też napisać **Opening scene (optional)** (scena otwierająca, opcjonalnie). Gra zaczyna się od niej słowo w słowo. Zostaw to pole puste, a AI przygotuje tylko pierwszy etap twojej historii, po czym odda ci prowadzenie.

<a id="write-your-story"></a>
## Napisz swoją historię

W kroku **Cele** pole **Your story (optional)** (twoja historia, opcjonalnie) mieści planowaną fabułę: jej najważniejsze momenty, złoczyńców, sekrety i możliwe zakończenie. GM trzyma się jej i nigdy jej nie przepisuje, a inni gracze nigdy jej nie widzą. Jeśli rozpiszesz etapy w formie listy, ekran DM pokaże je jako twój plan historii.

W dowolnym momencie możesz zmienić, kto prowadzi grę, oraz swoją historię w **Sesja → DM → Ustawienia**.

<a id="write-a-turn"></a>
## Napisz turę

Gdy pełnisz rolę DM, tekst wpisany w polu wiadomości staje się sceną twojej tury. GM przedstawia ją na ekranie niemal słowo w słowo i dodaje wynikające z niej działania: rzuty, zmiany przedmiotów i arkuszy, zmiany sceny i muzyki.

Wszystko, co ma wiedzieć tylko GM, umieść w podwójnych nawiasach, na przykład `((the innkeeper is lying))`. GM odczytuje ten tekst i nigdy nie pokazuje go w historii. Inni gracze nigdy go nie widzą, a podsumowania historii, agent Lorebook Keeper i generowanie portretów też go nie odczytują.

**DM tools** (narzędzia DM) nad polem wiadomości pomagają ci pisać:

- **Write draft** (napisz szkic) pisze następną scenę na podstawie twoich notatek, żeby można było ją poprawić.
- **Polish** (wygładzenie tekstu) poprawia brzmienie sceny i zachowuje wszystkie wydarzenia.
- **Ideas** (pomysły), **Person** (osoba), **Fight** (walka) i **Recap** (podsumowanie) podsuwają pomysły na dalsze wydarzenia, tworzą nową osobę, projektują walkę dla drużyny lub podsumowują dotychczasową historię.
- **Make something happen** (wywołanie wydarzenia) dodaje działanie do twojej tury: zarządzenie testu, rozpoczęcie walki, danie lub zabranie przedmiotu, wyleczenie lub zranienie kogoś, przyznanie nagrody, zmianę sceny, wprowadzenie kogoś albo zakończenie sesji. Test może być ukryty: GM porównuje umiejętność postaci z trudnością bez rzutu kością, a gracze nigdy tego nie widzą.

<a id="the-dm-screen"></a>
## Ekran DM

Naciśnij `Shift+D` albo kliknij **DM screen** (ekran DM) w narzędziach DM, żeby otworzyć ekran DM nad grą. Klawisz `Esc` przenosi cię z powrotem do historii. Ekran pokazuje:

- **Drużyna**: zdrowie każdego członka i działania dostępne jednym dotknięciem.
- **Story plan** (plan historii): etapy twojej historii lub cele pakietu Experience. Zaznacz etap, na którym obecnie jest historia, a GM zostanie o tym poinformowany.
- **People met** (poznane osoby) i **Miejsca**, pogrupowane według lokalizacji, z miejscem pobytu drużyny na początku. **Add person** (dodanie osoby) dodaje do gry kogoś z sekretem znanym tylko postaci GM.
- **Prepared fights** (przygotowane walki): walki z pakietu Experience i zapisane przez ciebie, gotowe do rozpoczęcia.
- **My notes** (moje notatki): prywatne notatki, które widzisz tylko ty. Nigdy nie są wysyłane do postaci GM.

Odnośniki na ekranie otwierają edytor danych gry, w którym możesz zmieniać zadania, walki, osoby i wątek fabularny AI.

<a id="fights"></a>
## Walki

Przy stylu walki **Opisywany** walka toczy się w twoich scenach. GM rozgrywa zgodnie z zasadami te tury przeciwników, które zostawisz do jego decyzji, ale nigdy nie decyduje o zakończeniu walki. To twoja decyzja.

Podczas opisywanej walki ekran DM pokazuje **Fight tracker** (tracker walki): rundę oraz zdrowie i stan każdego przeciwnika, a także to, czy nadal bierze udział w walce. Rozpoczęcie przygotowanej walki uzupełnia te dane. GM widzi twoje wartości w każdej turze i na ich podstawie prowadzi narrację. Żeby zakończyć walkę, użyj **End fight** (zakończenie walki): **Party wins** (drużyna wygrywa), **Foes give up** (przeciwnicy się poddają), **Party escapes** (drużyna ucieka) lub **Party loses** (drużyna przegrywa).

Przy pozostałych stylach walki korzystają ze swojego zwykłego ekranu walki. Zobacz [Game mode: walka](combat.md).

<a id="related-guides"></a>
## Powiązane przewodniki

- [Game mode: pierwsze kroki](getting-started.md)
- [Game mode: ustawienia historii](story-settings.md)
- [Game mode: walka](combat.md)
- [Game mode: sesje i zapisy gry](sessions-and-saves.md)
