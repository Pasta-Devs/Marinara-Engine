# Pisanie pakietów stworzeń

**Pakiet stworzeń** to grafika dla stworzeń, z którymi walczy się w trybie Game mode. Gdy pakiet jest wybrany, wróg, który nie ma własnego obrazu i dla którego pakiet zawiera grafikę, jest rysowany na planszy bitwy właśnie tą grafiką, a nie jako żeton. Grafika jest zwrócona w kierunku ostatniego ruchu wroga i ma rozmiar właściwy dla danego stworzenia. Wróg, dla którego pakiet nie ma grafiki, pozostaje żetonem. Jak to wygląda w grze, opisuje sekcja [Walka taktyczna i teren](../game/combat.md#tactical-battles-and-terrain).

Pakiet to jeden plik JSON (`.creatures.json`). Najłatwiej utworzyć go w zakładce **Creatures** (stworzenia) narzędzia Pixelforge, zewnętrznego programu, który buduje plik z jednego obrazka na każde stworzenie. Ten przewodnik opisuje sam plik, z myślą o osobach, które tworzą pakiety w inny sposób.

## Używanie pakietu

Zanim zaczniesz: utwórz albo pobierz plik `.creatures.json`. Pixelforge to osobna aplikacja do tworzenia treści, a nie część aplikacji Marinara Engine.

1. Otwórz zakładkę **Creatures** w narzędziu Pixelforge.
2. Aby wczytać plik, wybierz **Import a creature pack file** (import pliku pakietu stworzeń). W przypadku pakietu utworzonego w narzędziu Pixelforge wybierz **Save to the library** (zapis w bibliotece).
3. Wybierz **Use for fights** (użycie w walkach).

Wybrany pakiet jest używany w każdej walce. Aby wrócić do żetonów, usuń wybrany pakiet albo wybierz **Use tokens instead** (użycie żetonów).

## Plik

```json
{
  "creaturePackVersion": 1,
  "id": "my-monsters",
  "name": "My monsters",
  "version": 1,
  "author": "Robin",
  "tileSize": 48,
  "sheets": [{ "id": "s1", "png": "data:image/png;base64,iVBORw0KGgo...", "width": 2048, "height": 1536 }],
  "creatures": [
    {
      "id": "goblin",
      "match": ["5e-2014/creatures/goblin", "Goblin"],
      "size": "small",
      "w": 1,
      "h": 2,
      "frames": 1,
      "variants": [
        { "sheet": "s1", "x": 0, "y": 0 },
        { "sheet": "s1", "x": 1, "y": 0 }
      ]
    }
  ]
}
```

| Pole | Znaczenie |
| --- | --- |
| `creaturePackVersion` | `1` albo `2` dla pakietu z grafiką latania (Capability API 1.352). |
| `id` | Małe litery, cyfry, `_` i `-`. Biblioteka zapisuje zaimportowany pakiet pod `local/<id>`. |
| `name`, `author` | Wyświetlane w bibliotece. `author` jest opcjonalne. |
| `version` | Liczba całkowita. Raz zapisanej wersji nigdy się nie nadpisuje: aby zmienić pakiet, podnieś jego wersję. Ponowny import tego samego pliku niczego nie zmienia. |
| `tileSize` | Rozmiar jednego pola w pikselach, wielokrotność 16 od 16 do 96. Siatka trybu Game mode ma 48. |
| `sheets` | Do 64 obrazów, każdy o boku najwyżej 8192 pikseli. |
| `creatures` | Do 2000 stworzeń. |
| Rozmiar pliku | Najwyżej 32 MB. |

## Arkusze

Wartość `png` arkusza musi być **adresem data URL** obrazu PNG: `data:image/png;base64,`, a po nim base64 i nic więcej. Odnośnik do obrazu umieszczonego gdzie indziej zostaje odrzucony, tak samo jak cokolwiek po base64. Dzięki temu pakiet może pokazywać wyłącznie własne obrazy. `width` i `height` muszą odpowiadać rzeczywistemu rozmiarowi PNG: Engine odczytuje go z nagłówka obrazu i odrzuca pakiet, którego arkusze podają inne wartości.

## Stworzenie

| Pole | Znaczenie |
| --- | --- |
| `id` | Identyfikator stworzenia w pakiecie, unikalny. |
| `match` | Stworzenia, których dotyczy ta grafika: od 1 do 16 wpisów. Każdy wpis to stworzenie z zestawu zasad albo nazwa, a jedna lista może łączyć oba rodzaje. |
| `size` | `tiny`, `small`, `medium`, `large`, `huge` lub `gargantuan`. To etykieta dla osób czytających plik. Nie zmienia ani obrazu (jego rozmiar określają `w` i `h`), ani liczby pól zajmowanych przez stworzenie: jest to jedno pole, chyba że zestaw zasad podaje więcej. |
| `w`, `h` | Rozmiar jednej klatki w polach, każdy od 1 do 6. |
| `frames` | `1` dla nieruchomego stworzenia, `3` dla chodzącego (krok, postawa, krok). |
| `variants` | Jego warianty wyglądu, od 1 do 8, każdy wskazujący, gdzie na arkuszu zaczyna się jego blok: `sheet` oraz lewe górne pole `x`, `y`. |
| `fly` | Opcjonalne, wymaga `creaturePackVersion` 2: bloki latania, ułożone jak blok chodzenia (trzy klatki w poziomie, cztery kierunki w pionie), rozmieszczone jak `variants`. Jeden dla wszystkich wariantów wyglądu albo po jednym na wariant, w tej samej kolejności. |

### Latanie

Stworzenie z `fly` jest rysowane z bloku latania, z klatkami odtwarzanymi w kolejności 0, 1, 2, 1, gdy w walce jest pokazywane w powietrzu. Tak jest wtedy, gdy spełnia którykolwiek z tych warunków:

- ma prędkość lotu i nie ma prędkości chodu
- zawisa w powietrzu
- znajduje się nad ziemią
- leciało w tej turze (wykonało krok możliwy tylko dzięki lotowi, na przykład nad wodą)

W pozostałych przypadkach jest rysowane ze swojego zwykłego wyglądu.

Pakiet map Experience, którego pakiety stworzeń mają grafikę latania, wymaga Capability API 1.352.

### Co wskazuje `match`

- **Stworzenie z zestawu zasad:** `<catalog>/<entry>` (na przykład `creatures/goblin`) pasuje do tego wpisu bestiariusza w dowolnym zestawie zasad. `<ruleset>/<catalog>/<entry>` (na przykład `5e-2014/creatures/goblin`) pasuje do niego tylko w tym jednym zestawie zasad.
- **Nazwa:** pasuje do wroga o tej nazwie. Wielkość liter i interpunkcja nie mają znaczenia, podobnie jak liczba na końcu, więc "Goblin 2" to goblin.

Uczestnik walki z bestiariusza zestawu zasad jest dopasowywany najpierw po wpisie, a dopiero potem po nazwie. Jeśli dwa stworzenia pasują do tego samego, wygrywa to, które w pakiecie występuje wcześniej; Engine odnotowuje to podczas importu pakietu.

### Rozmiary

Klatki liczy się w polach, a stworzenie jest rysowane wyśrodkowane, tak że stoi na dolnej krawędzi swojego pola, więc duże stworzenie zachodzi na sąsiednie pola. Na siatce 48-pikselowej dobrze wyglądają takie rozmiary:

| Stworzenie | Klatka (`w` na `h`) |
| --- | --- |
| Drobne albo małe lub średnie czworonożne | 1 na 1 |
| Małe lub średnie, stojące prosto | 1 na 2 |
| Duże | 2 na 2 albo 2 na 3, jeśli stoi prosto (ogr, golem) |
| Ogromne | 3 na 3 albo 3 na 4, jeśli stoi prosto (olbrzym) |
| Gigantyczne | 4 na 4 |

### Blok: wiersze i klatki

Każdy wariant wyglądu to **blok** na jego arkuszu. Blok ma szerokość `frames` klatek i wysokość 4 wierszy, a każda klatka ma `w` na `h` pól. Wiersze odpowiadają kierunkom, w które zwrócone jest stworzenie, w tej kolejności:

1. w dół (w stronę patrzącego)
2. w lewo
3. w prawo
4. w górę (widok od tyłu)

Nieruchome stworzenie (`frames: 1`) to jedna kolumna z czterema kierunkami. Chodzące (`frames: 3`) ma w każdym wierszu krok, postawę i krok, jak w typowym arkuszu sprite'ów z animacją chodu. Każdy blok musi w całości mieścić się na swoim arkuszu; Engine wymienia każdy, który wychodzi poza krawędź.

### Warianty wyglądu

Gdy stworzenie ma kilka wariantów wyglądu (inne ubrania, kolory albo broń), każdy uczestnik walki tego rodzaju dostaje jeden z nich. Uczestnik walki przy każdym rysowaniu zachowuje ten sam wariant, a dwa gobliny w jednej walce mogą się różnić. Wszystkie warianty wyglądu danego stworzenia mają ten sam rozmiar.

W zakładce **Creatures** narzędzia Pixelforge przycisk **Add looks** (dodanie wariantów wyglądu) obok stworzenia dodaje kolejne obrazy o tym samym rozmiarze co pierwszy, łącznie do ośmiu.
