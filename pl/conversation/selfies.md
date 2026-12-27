# Selfie

Selfie to obraz, który postać generuje z samej siebie i wysyła w czacie Conversation, jak zdjęcie udostępnione w komunikatorze. Ten przewodnik opisuje włączanie selfie, wybór ich wyglądu, ręczne proszenie o selfie i wiadomości wideo.

Selfie pochodzą z opcjonalnego pakietu **Illustrator** i korzystają z generowania obrazów. Każde selfie to jedno żądanie obrazu do wybranej usługi, więc pozostają wyłączone, dopóki ich nie skonfigurujesz. Różnią się od obrazów scen w trybach Roleplay i Game Mode.

## Włącz selfie

Zanim zaczniesz: zainstaluj pakiet **Illustrator** z **Agents → Agent Organizer** (organizator agentów) i dodaj konto obrazów, czyli konto usługi, która tworzy obrazy (zobacz [Dostawcy generowania obrazów i konfiguracja](../media/image-providers.md)).

1. Otwórz czat Conversation, a potem otwórz **Chat Settings** (ustawienia czatu).
2. Znajdź sekcję **Agents** i otwórz **Illustrator Settings**.
3. Włącz **Generated Selfies** (generowane selfie). Poniżej pojawią się ustawienia selfie.
4. W polu **Selfie model** (model selfie) wybierz konto obrazów albo zostaw pole puste, żeby użyć swojego domyślnego modelu obrazów (**Connections → Jobs**).

Włączenie **Generated Selfies** włącza też główny przełącznik **Commands** dla tego czatu.

Postacie wysyłają selfie dopiero wtedy, gdy jest model obrazów: **Selfie model** albo twój domyślny model obrazów. Gdy nie ma żadnego z nich, ustawienia pokazują komunikat "Choose a Selfie Provider to let characters generate selfie images."

Jeśli to nie zadziałało: sekcja **Illustrator Settings** pokazuje się tylko wtedy, gdy zainstalowano Illustrator. Selfie wymagają też komendy **Selfies** (zobacz [Wybierz, których komend może używać postać](getting-started.md#choose-which-commands-a-character-can-use)).

## Ustawienia selfie

Wszystkie leżą w **Illustrator Settings** i dotyczą tylko bieżącego czatu.

- **Selfie model**: konto obrazów, które rysuje obraz. Domyślnie **Default Images model**: twój domyślny model obrazów z **Connections → Jobs**. Pole podaje model, którego użyje. Gdy nie ma domyślnego modelu obrazów, widnieje w nim **None (no default Images model)**.
- **Prompt Model** (model promptu): model tekstowy, który pisze opis obrazu. Domyślnie **Agent default** (ustawienie domyślne agenta): własny model agenta Illustrator, w przeciwnym razie twój model Agents, a w przeciwnym razie model czatu. Pole podaje model, którego użyje.
- **Image Style** (styl obrazu): zapisany zestaw słów opisujących styl graficzny, takich jak "anime". Domyślnie jest to styl domyślny z Style Profiles w ustawieniach zaawansowanych. Zobacz [Profile stylu obrazów](../media/style-profiles.md).
- **Images Per Generation** (obrazy na generowanie): ile wariantów zrobić dla każdej ilustracji lub selfie.
- **Resolution** (rozdzielczość): rozmiar obrazu. Pokazuje się, gdy selfie mają model obrazów. Domyślnie 896x1152.
- **Send Avatar References**: wysyła awatar lub sprite'a postaci jako obraz referencyjny. Domyślnie wyłączone. Działa tylko wtedy, gdy usługa obrazów przyjmuje obrazy referencyjne.
- **Attach Card Appearance**: dodaje do promptu tekst **Appearance** z karty każdej wymienionej postaci. Domyślnie wyłączone.

Opcje **Resolution**: 512x512, 512x768, 768x768, 768x1024, 896x1152 i 1024x1024. Rozdzielczość 896x1152 to wysoki portret, który pasuje do większości selfie.

**Send Avatar References** i **Attach Card Appearance** mają po cztery opcje: **Off**, **Images only**, **Videos only** i **Images and videos**.

Jeśli karta lub persona używa opcji **Tagi obrazów** (zakładka **Tagi obrazów** w sekcji **Wygląd** w edytorze, z zaznaczonym **Używaj do promptów obrazów**), Marinara wysyła je zamiast prozy z pola **Wygląd**. Wariant wyglądu aktywny w czacie używa własnych tagów lub prozy. Skorzystaj z tego, gdy pole **Wygląd** jest napisane na potrzeby fabuły, a nie obrazów. Gdy **Attach Card Appearance** jest włączone, a na selfie jest jedna postać, jej **Negative tags** trafiają do promptu negatywnego. Selfie grupowe je pomija.

Przy selfie, które postać wysyła w odpowiedzi, wysyłane są też obrazy z pola **Reference images** (obrazy referencyjne) wpisów lorebooka aktywnych dla tej odpowiedzi, jeśli usługa obrazów przyjmuje obrazy referencyjne. Nie włącza ich żadne ustawienie. Usługi Stability AI, Arli AI, SD Web UI i Draw Things nie dostają żadnych, bo użyłyby obrazu z wpisu jako obrazu początkowego selfie. Selfie, o które prosisz ręcznie, nie wysyła żadnych.

<a id="ask-for-a-selfie-by-hand"></a>

## Poproś o selfie ręcznie

Wpisz `/selfie` w polu wiadomości albo kliknij **Selfie** w sekcji **Gallery** czatu. Każde selfie używa **Selfie model** i kosztuje jedno żądanie obrazu.

1. Wpisz `/selfie`, potem podaj, kto ma się pojawić i co ma przedstawiać obraz.
   - `/selfie at the beach`: pierwsza postać w czacie na plaży.
   - `/selfie Emma at the beach`: postać Emma. Wystarczy imię, jeśli nosi je tylko jedna postać. W przeciwnym razie wpisz pełne imię i nazwisko.
   - `/selfie me in the rain`: twoja persona. Działają też `myself` i imię twojej persony.
   - `/selfie Emma with="James, me" at the beach`: selfie grupowe. Emma robi zdjęcie, a James i ty się na nim pojawiacie. `with=` umieść po imieniu osoby robiącej zdjęcie. Możesz podać do 6 osób, używając pełnego imienia i nazwiska, imienia, które nosi tylko jedna postać lub `me`.
2. Kliknij **Send** lub naciśnij <kbd>Enter</kbd>, jeśli **Send on Enter** jest włączone dla twojego trybu czatu. Jeśli menu komend jest jeszcze otwarte, naciśnij <kbd>Enter</kbd> ponownie, żeby wysłać polecenie.
3. Jeśli **Pokazuj polecenia mediów przed wysłaniem** jest włączone (**Ustawienia → Obrazy i wideo → Ogólne generowanie**), przejrzyj lub edytuj prompt i kliknij **Generuj**. Jeśli anulujesz, żądanie wygenerowania obrazu nie zostanie wysłane.

Selfie pojawia się w nowej wiadomości osoby, która jest na zdjęciu, i zapisuje się w Gallery. Twoje selfie jest wysyłane jako twoja wiadomość i nie wywołuje odpowiedzi. Wyślij wiadomość, jeśli postacie mają odpowiedzieć. Późniejsze odpowiedzi dostają krótką notatkę o obrazie, tak samo jak przy selfie postaci.

Model piszący prompt obrazu dodaje jedno proste zdanie o tym, co widać. Kliknij obraz, aby przeczytać to zdanie nad promptem. Późniejsze odpowiedzi odczytują to zdanie zamiast promptu. Jeśli **Image captioning** jest włączone, odczytują opis modelu opisującego obrazy. Gdy zdania brakuje, odczytują początek promptu.

Model opisujący obraz czyta tyle ostatnich wiadomości, ile Illustrator czyta dla obrazu (**Agent Budget**). Tekst po imieniu trafia na koniec i określa zawartość obrazu. Aby uwzględnić wszystkie postacie, poproś o grupowe selfie, na przykład `/selfie me group selfie with everyone`. Na swoim selfie znajdziesz się także ty.

Pozycja **Selfie** w menu plusa otwiera formularz dla tej samej komendy. W **Kto jest na zdjęciu** wybierz dowolną liczbę postaci i opcję **Ja**. Pierwsza wybrana osoba wysyła selfie, a pozostałe są na obrazie. Formularz pokazuje uruchamianą komendę jako `/selfie "Emma" with="James, me"`. Postać z przecinkiem lub cudzysłowem w imieniu może wysłać selfie, jeśli wybierzesz ją jako pierwszą, ale nie może być jedną z pozostałych osób, bo lista `with="..."` nie może zawierać takiego imienia. Formularz o tym informuje. Ponowne wpisanie nadawcy w `with=` nie ma żadnego skutku.

Grupowe selfie publikuje osoba, która je robi. Model przygotowujący obraz dostaje informację o pozostałych osobach i rysuje każdą według jej własnego wyglądu i obrazu referencyjnego, zgodnie z **Send Avatar References** i **Attach Card Appearance**. Pomija ich **Negative tags**. Późniejsze odpowiedzi widzą notatkę taką jak `[Emma sent a selfie with James and Fel: …]`.

Fragment słowa nie jest rozpoznawany jako imię. W `/selfie a cozy morning` cały tekst opisuje obraz. Ujmij imię w cudzysłów, aby zostało odczytane jako imię: `/selfie "Emma Frost" waving`.

Aby użyć Gallery:

1. Otwórz **Chat Settings** i rozwiń sekcję **Gallery**.
2. Kliknij **Selfie**. Gdy postaci jest więcej niż jedna, wybierz obok przycisku, kto ma zrobić selfie.
3. Poczekaj, aż przycisk przestanie pokazywać **Generating...**.

Zobaczysz komunikat "Selfie generated.", a obraz pojawi się w czacie.

Jeśli obraz powstał, ale nie można go opublikować, zostanie w Gallery i zobaczysz "The selfie was saved to the Gallery." Do użycia `/selfie me` wybierz personę dla czatu.

## Jak postacie wysyłają selfie

Postać sama decyduje, kiedy wysłać selfie. Nie musisz nic wpisywać. Aplikacja generuje obraz i publikuje go, a późniejsze odpowiedzi widzą krótką notatkę o tym, co przedstawiał.

Jeśli czat ma [własnych agentów](../agents/custom-agents.md), którzy działają przed odpowiedzią i dodają do niej tekst, model piszący opis obrazu czyta też to, co napisali na potrzeby tej odpowiedzi. Chodzi o agentów z ustawieniami **Pre-Generation** (przed generowaniem) i **Context Injection**. Agent, który śledzi, gdzie jest postać i co ma na sobie lub w ręku, wpływa więc także na obraz. W razie sprzeczności pierwszeństwo ma opis samego selfie. Selfie, o które prosisz ręcznie, nie korzysta z tych notatek.

Jeśli w czacie grupowym włączono **Character Exchanges** (wymiana wiadomości między postaciami) w **Chat Settings → Autonomous Messaging**, postać może też zrobić selfie z innymi postaciami z czatu. Tag wymienia je z imienia i wszystkie są widoczne na obrazie. Jeśli **Character Exchanges** jest wyłączone lub imię nie należy do żadnej postaci w czacie, efekt przedstawia tylko nadawcę. Przy wyłączonej opcji **Character Exchanges** dotyczy to także prośby postaci o "group selfie with everyone" w jej własnej odpowiedzi. Gdy prosisz o nie ręcznie, te słowa nadal obejmują cały czat.

Jeśli to nie zadziałało: gdy w wiadomości widzisz dosłowny tekst `[selfie...]`, sprawdź, czy czat jest w trybie Conversation, czy **Commands** i **Selfies** są włączone, a **Generated Selfies** jest włączone i ustawiono **Selfie model** albo domyślny model obrazów. Jeśli generowanie się zaczyna, ale kończy się błędem, przeczytaj błąd o koncie obrazów.

## Zrób selfie ponownie

1. Kliknij selfie w czacie, aby je otworzyć.
2. Kliknij **Regenerate image** (okrągła strzałka obok przycisku pinezki).
3. Jeśli chcesz, edytuj prompty, w tym **Character prompts**. Wybierz **Image model** albo zostaw **Chat's image provider**.
4. Kliknij **Generate image**.

Nowy obraz zastępuje stary w wiadomości. Stary zostaje w galerii (Gallery). Jeśli zostawisz prompt bez zmian, nowy obraz zachowa zdanie opisujące, co przedstawia. Po edycji promptu lub **Character prompts** albo użyciu **Inpaint image** nie ma tego zdania. Każda próba to jedno żądanie obrazu.

<a id="video-messages"></a>

## Wiadomości wideo

Postać może wysłać krótką wiadomość wideo. Najpierw zainstaluj Illustrator. Selfie mogą pozostać wyłączone.

Aby samodzielnie poprosić o wideo, wpisz `/video` albo `/video Aster`, aby wybrać postać. Możesz też kliknąć **Video** w sekcji **Gallery** czatu, która używa postaci wybranej tam. Klip przychodzi jako nowa wiadomość i odtwarza się w czacie. Pokazuje najnowszy moment rozmowy: model, który pisze prompt, czyta tyle ostatnich wiadomości, ile czyta Illustrator przy obrazie (jego **Agent Budget**). Możesz też animować obraz z galerii. Klip kontynuuje ten obraz i dołącza do najnowszej odpowiedzi.

Jeśli nie da się dodać klipu do czatu, jest on nadal zapisany na karcie **Videos** w galerii. Galeria własna postaci pokazuje wideo tylko wtedy, gdy klip przedstawia tę postać (zobacz [Galerie postaci i person](../characters/galleries.md)).

### Ustawienia wideo

Otwórz **Chat Settings → Agents → Illustrator Settings**, **Video messages**.

- **Generated Videos**: pozwala postaciom wysyłać wiadomości wideo samodzielnie. W nowych czatach jest domyślnie wyłączone, bo każdy klip to żądanie wideo. Wymaga też **Videos** na liście **Commands**.
- **Interwał generowania filmów**: pokazuje się po włączeniu opcji **Wygenerowane filmy**. Określa, ile wiadomości musi minąć między klipami. Ustaw **0**, żeby wyłączyć automatyczne klipy.
- **Video model**: konto wideo. **Default video provider** używa twojego ustawienia domyślnego.
- **First frame**: obraz, od którego zaczyna się klip (patrz niżej).

`/video` i przycisk **Video** w galerii działają tak czy inaczej i ignorują ten odstęp. Przesunięcie swipe odpowiedzi, która wysłała klip, pozwala nowemu swipe'owi wysłać własny. W czacie grupowym każda postać może wysłać jeden klip na odpowiedź, do **Filmy na odpowiedź** (domyślnie 3) w **Ustawienia → Obrazy i wideo → Generowanie wideo**.

Opcje **First frame**:

- **New selfie, or the avatar if no selfie provider** (domyślnie): nowe selfie, gdy selfie są włączone i mają model obrazów, w przeciwnym razie awatar.
- **New selfie, then animate it**: zawsze nowe selfie, zapisane też w galerii. Wymaga włączonych selfie i modelu obrazów.
- **Avatar or sprite**: awatar albo sprite całej postaci, jeśli nie ma awatara.
- **Prompt only (no picture)**: bez obrazu. Niektóre przepływy ComfyUI nie działają bez obrazu. Jeśli włączono **Send Avatar References**, a obejmuje on wideo, ta opcja czyta **Prompt only (avatar from Send Avatar References)** i zaczyna od awatara.

Gdy **Pokazuj polecenia mediów przed wysłaniem** jest włączone, przeglądasz prompt selfie razem z promptem klipu.

Obrazy w innych formatach, takich jak WebP, są konwertowane dla usługi wideo. Jedna wiadomość wideo to jedno żądanie wideo, plus żądanie obrazu, gdy zaczyna się od nowego selfie. Twój **Prompt Model** pisze prompt wideo, a jego instrukcje znajdziesz w **Ustawienia → Obrazy i wideo → Nadpisania poleceń**, w sekcji **Video prompt templates** (szablony promptów wideo; zobacz [Nadpisywanie promptów obrazów i wideo](../media/prompt-overrides.md)).

## Gdy postać wspomina o zdjęciu, ale go nie wysyła

Modele czasem piszą "oto zdjęcie" i pomijają tag. Marinara rozpoznaje typowe zapowiedzi po angielsku i niemiecku i mimo to robi selfie. Zdjęcia tylko obiecane, uzależnione od warunku lub odmówione niczego nie wysyłają.

Dla innych sformułowań i języków włącz **Decision model check** (sprawdzenie przez model decyzyjny) w **Illustrator Settings** danego czatu. [Decision model](../connections/decision-models.md) (model decyzyjny) czyta wtedy każdą odpowiedź, która wspomina o zdjęciu, ale nie ma tagu, i decyduje, czy wysłać selfie. Opcja jest domyślnie wyłączona i wymaga ustawionego Decision model.

## Odniesienie: tag selfie

Postacie proszą o selfie za pomocą tagu w swojej odpowiedzi. Nigdy go nie wpisujesz. Wygląda jak `[selfie]`, opcjonalnie z kontekstem:

```text
[selfie: context="standing beside the river at sunset"]
```

Działają też `[selfie: "standing beside the river"]` i `[selfie: standing beside the river]`, w dowolnej wielkości liter. Aplikacja usuwa tag i publikuje obraz.

Jeśli **Character Exchanges** jest włączone, w tagu można wymienić pozostałe osoby na selfie. `context` może być przed listą lub za nią.

```text
[selfie: with="Starfire, Raven" context="the three of us on the rooftop"]
```

## Powiązane przewodniki

- [Tryb Conversation: pierwsze kroki](getting-started.md)
- [Dostawcy generowania obrazów i konfiguracja](../media/image-providers.md)
- [Profile stylu obrazów](../media/style-profiles.md)
