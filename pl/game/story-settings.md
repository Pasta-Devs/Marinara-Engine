# Game Mode: ustawienia historii

Cztery ustawienia decydują o tym, co może zawierać historia gry i jak mocne są jej treści: kategoria treści, styl historii, przemoc i granice treści. Wybierz je podczas tworzenia gry, a podczas rozgrywki zmieniaj wszystkie oprócz kategorii treści.

<a id="story-style-violence-and-content-boundaries"></a>

## Styl historii, przemoc i granice treści

Ustawienia znajdują się w kroku **World** (Świat) kreatora konfiguracji, razem pod **Content Rating (sexual content)** (Kategoria treści (treści seksualne)). Po rozpoczęciu gry możesz zmienić je wszystkie oprócz kategorii treści. Zobacz [Zmiana ustawień podczas gry](#change-them-during-a-game).

| Ustawienie | Domyślnie | O czym decyduje |
| --- | --- | --- |
| **Content Rating (sexual content)** | SFW | **SFW**: romans i czułość, a sceny seksu kończą się przed opisem szczegółów. **NSFW**: sceny seksu mogą być opisane dosłownie. To ustawienie dotyczy tylko treści seksualnych. |
| **Story style** (Styl historii) | Standardowy | **Standard** (Standardowy): błędy i pech mają rzeczywiste konsekwencje. **Gentle** (Łagodny): prawdziwe wyzwania, ale niepowodzenia nie przeradzają się w karę lub traumę. |
| **Violence** (Przemoc) | Poważna (SFW) lub Dosłowna (NSFW) | **Mild** (Łagodna), **Serious** (Poważna) lub **Graphic** (Dosłowna): sposób przedstawiania przemocy. Początkowo to **Serious** dla SFW i **Graphic** dla NSFW, zgodnie z dotychczasowym znaczeniem obu kategorii. |
| **Content boundaries** (Granice treści) | Brak | Tematy, których nigdy nie chcesz w historii, po jednym w wierszu, na przykład `harm to animals`. |

<a id="the-gentle-story-style"></a>

## Styl historii Gentle

Wybierz **Gentle**, jeśli chcesz cieszyć się historią i jej postaciami bez karania każdego potknięcia przez GM (mistrza gry, czyli AI prowadzące grę). Przy **Gentle**:

- Niepowodzenia kosztują czas, utratę twarzy, zasoby lub konieczność obrania okrężnej drogi. Mistrz gry nie odpowiada na nie obrażeniami, upokorzeniem, utratą kogoś bliskiego ani traumą, ku której nie kierujesz historii.
- Mistrz gry prosi o test umiejętności tylko wtedy, gdy znaczenie ma umiejętność lub wybór twojej postaci. Nigdy nie rzuca przeciw czemuś, czego postać nie kontroluje, na przykład niepełnosprawności, schorzeniu, swojemu ciału czy pochodzeniu. Zobacz [Testy umiejętności w grze Gentle](dice-and-skill-checks.md#skill-checks-in-a-gentle-game).
- Świat jest planowany z ciepłem: wątki wyrastają z nadziei i relacji równie często jak z bólu z przeszłości, a zwroty akcji zaskakują cię, zamiast zdradzać twoje zaufanie.

**Gentle** zastępuje tylko wbudowane instrukcje mistrza gry. Jeśli masz własny **GM Prompt** (Prompt mistrza gry), mistrz gry zachowuje twój tekst. Walka, obrażenia i ustawienie trudności działają tak samo w obu stylach.

<a id="content-boundaries"></a>

## Granice treści

Wpisz jeden temat w każdym wierszu, najwyżej 40 tematów i łącznie 2 000 znaków. Wszystko ponad którykolwiek z limitów jest pomijane. Mistrz gry traktuje każdy temat jako nieprzekraczalną granicę, ważniejszą od kategorii treści, tonu, osobowości dowolnej postaci i fabuły. Nie porusza tych tematów, nie używa ich jako zagrożenia, zwrotu akcji lub historii postaci ani ich nie sugeruje. Jeśli samodzielnie poruszysz taki temat, mistrz gry ogranicza go do minimum i przechodzi dalej. Granice działają w obu stylach historii i obu kategoriach treści, a własne wytyczne kategorii nie mogą ich usunąć.

> **Uwaga:** Historię pisze model AI, więc Marinara nie może zagwarantować, że wymieniony temat nigdy się nie pojawi. Jeśli się przedostanie, wybierz inny wariant odpowiedzi lub ją edytuj.

<a id="edit-the-rating-guidelines"></a>

## Edycja wytycznych kategorii treści

Pod przyciskami kategorii rozwiń **Edit rating guidelines** (Edytuj wytyczne kategorii treści), żeby zobaczyć tekst, który mistrz gry otrzymuje dla wybranej kategorii, przemocy i stylu historii. Edytuj go, żeby ustalić własne zasady treści dla tej gry, albo kliknij **Reset to default** (Przywróć domyślne), żeby wrócić do wbudowanego tekstu. Dopóki go nie zmieniasz, dopasowuje się do wybranej kategorii, przemocy i stylu.

<a id="change-them-during-a-game"></a>

## Zmiana ustawień podczas gry

Otwórz **Chat Settings → Prompt Preset** (ustawienia czatu → preset promptu). W grze ta sekcja zawiera też **Story style**, **Violence**, **Content boundaries** i **Rating guidelines** (Wytyczne kategorii treści). Zmiany obowiązują od następnej tury. Sama kategoria treści jest ustalona na stałe po utworzeniu gry.

Preset promptu może też przenosić styl historii, poziom przemocy i granice, żeby można było używać ich w każdej grze. Zobacz [Ustawienia historii gry](../prompts/presets.md#game-story-settings).

## Powiązane przewodniki

- [Game Mode: pierwsze kroki](getting-started.md)
- [Game Mode: kości i testy umiejętności](dice-and-skill-checks.md)
- [Edytor presetów i menedżer promptów](../prompts/presets.md)
