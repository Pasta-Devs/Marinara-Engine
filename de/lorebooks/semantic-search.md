# Semantische Suche für Lorebooks

Mit der semantischen Suche wird ein Lorebook-Eintrag über seine Bedeutung aktiv, nicht nur bei exakten Schlüsselwörtern. Ein Eintrag mit dem Schlüsselwort „sword“ passt dann auch auf eine Nachricht, in der „blade“ steht. Nutze sie, wenn du für dieselbe Idee viele verschiedene Wörter verwendest.

Sie arbeitet mit Embeddings, also Zahlenreihen, die die Bedeutung eines Texts erfassen. Marinara speichert für jeden Eintrag ein Embedding, auch Vektor genannt. Das Erzeugen dieser Embeddings heißt Vektorisieren. Im Chat berechnet Marinara ein Embedding für deine letzten Nachrichten und sucht die Einträge, die ihnen am nächsten kommen.

Die semantische Suche liefert zusätzliche Treffer. Deine Schlüsselwörter funktionieren weiter. Unter den Budgets haben Schlüsselwort- und semantische Treffer den gleichen Rang. Passen nicht alle Treffer hinein, entscheidet der Wert **Reihenfolge** der Einträge, welche hinzugefügt werden.

## Die semantische Suche einrichten

Du brauchst zuerst eine Embedding-Quelle, dann den Schalter **Vectors** (Vektoren) und dann einen Vektorisierungsdurchlauf.

### Schritt 1: Eine Embedding-Quelle wählen

Eine Embedding-Quelle ist das Modell, das Text in Vektoren umwandelt. Es gibt drei Arten:

| Quelle | Benötigt | Einrichtung |
| --- | --- | --- |
| **Integriertes Modell (Embeddings)** | Einen einmaligen Download. Läuft auf deinem Computer ohne API-Key. | [Das eingebaute Embedding-Modell verwenden](../connections/local-model.md#use-the-built-in-embedding-model) |
| **Integriertes Modell** | Das bereits heruntergeladene eingebaute Chat-Modell. In Lite-Builds ausgeblendet. | [Eingebautes Modell einrichten](../connections/local-model.md) |
| Ein Modell mit eingestelltem Embedding-Modell | Einen Dienst, der Embeddings anbietet. Das tut nicht jeder Dienst; wenn deiner es nicht tut, fordert dich der Editor auf, einen separaten Dienst für Embeddings zu nutzen. | Option 1 unten |

Für die meisten ist **Integriertes Modell (Embeddings)** die einfachste Wahl.

Option 1: ein Embedding-Modell, das bei einem deiner Modelle eingestellt ist.

1. Öffne **Connections** (Verbindungen) und klick auf das Modell, um **Edit model** (Modell bearbeiten) zu öffnen.
2. Klick auf **More** (Mehr) und suche **Semantic search (embeddings)** (semantische Suche).
3. Gib den Namen eines Embedding-Modells ein, etwa `text-embedding-3-small`. Bist du dir beim Namen unsicher, schau in der Dokumentation deines Dienstes nach oder nimm stattdessen das eingebaute Modell.
4. Speichere das Modell.
5. Klick zur Prüfung auf **Test embedding** (Embedding testen). Marinara speichert zuerst, bettet einen kurzen Beispieltext ein und zeigt die Vektorgröße an, etwa „1536 dimensions“, oder den Fehler, den der Dienst zurückgegeben hat.

Um Embedding-Anfragen über den Key und die Adresse eines anderen Kontos zu schicken, wähle eines seiner Modelle unter **Embedding provider** (Embedding-Anbieter). Der Standard ist **Same as this provider** (wie dieser Anbieter). Hat das gewählte Modell ein eigenes Embedding-Modell, nutzt Marinara dieses. Andernfalls nutzt es den hier eingetippten Modellnamen.

Option 2: ein eingebautes Modell. Lade **Integriertes Modell (Embeddings)** unter **Verbindungen → Built-in** herunter und klick dann auf **Für Embeddings verwenden**. Siehe [Das eingebaute Embedding-Modell verwenden](../connections/local-model.md#use-the-built-in-embedding-model). Das eingebaute Chat-Modell kann ebenfalls Embeddings erzeugen und erscheint nach dem Download als **Integriertes Modell** in der Auswahl.

Um eine Quelle zum Standard für jedes Modell zu machen, das keine eigene festlegt, öffne **Connections** und wähle sie auf dem Tab **Jobs** (Aufgaben) bei **Embeddings**. Die Einstellung eines Modells hat weiterhin Vorrang. Der Standardeintrag **Marinara's own search** (Marinaras eigene Suche) behält den eingebauten Rückfall bei.

### Schritt 2: Vectors einschalten

Ein neues Lorebook beginnt mit ausgeschalteten **Vektoren**, außer du hast **Vektoren** im Fenster **Lorebook erstellen** oder **Vectors on for new lorebooks** unter **Einstellungen → Erweitert → Funktionen** eingeschaltet.

1. Öffne das Lorebook und bleib auf dem Tab **Overview** (Übersicht).
2. Schalte **Vectors** ein. Ist der Schalter an, lassen sich Einträge auch über ihre Bedeutung finden. Ist er aus, funktionieren Schlüsselwörter weiter, und das Lorebook wird nicht vektorisiert.

Solange **Vectors** aus ist, zeigt das Panel „Semantic search is disabled by the lorebook-level Vectors toggle.“

### Schritt 3: Die Einträge vektorisieren

1. Wähle im Panel **Semantische Suche (Embeddings)** eine Quelle aus der Auswahlliste. Die erste Option ist **Keine semantische Suche**. Danach kommen die eingebauten Modelle, wenn sie heruntergeladen sind (**Integriertes Modell (Embeddings)**, dann **Integriertes Modell**), und schließlich deine geeigneten Modelle.
2. Klick auf **Vectorize N missing**, zum Beispiel „Vectorize 5 missing“.
3. Warte. Ein Chip zeigt den Fortschritt, etwa „8/12 entries vectorized“, und wird grün, sobald alle fertig sind.

Wenn es nicht funktioniert hat: Ist bei keinem Modell ein Embedding-Modell eingestellt, zeigt das Panel „No connections with an embedding model configured. Set an Embedding Model on a connection first.“ Schließ Schritt 1 ab und versuch es erneut.

## Das Panel Semantic search (embeddings)

Nachdem du **Vectors** eingeschaltet hast, erscheint das Panel auf dem Tab **Overview** mit diesen Einstellungen.

| Einstellung | Wirkung | Standard | Bereich |
| --- | --- | --- | --- |
| **Query Messages** | Mit wie vielen deiner letzten Nachrichten gesucht wird. 0 nutzt alle verfügbaren Nachrichten. | 10 | 0 bis 100 |
| **Score Threshold** | Die Ähnlichkeit, die ein Eintrag zum Aktivieren braucht. Höher heißt strenger. | 0.3 | 0 bis 1 |
| **Vector Limit** | Die Höchstzahl an Einträgen, die dieses Lorebook in einer Antwort über die Bedeutung beisteuern kann. | 10 | 1 bis 100 |

**Include character context** (Charakterkontext einbeziehen) durchsucht zusätzlich die letzten Antworten der Charaktere, getrennt von deinen Nachrichten, und behält den stärkeren Treffer. Die Option bettet zusätzlichen Text ein und ist standardmäßig aus. **Query Messages** gilt dann auch für die Antworten der Charaktere.

Ein niedriger **Schwellenwert** wie 0,2 liefert mehr Treffer, darunter aber möglicherweise auch themenfremde Einträge. Ein hoher Wert wie 0,5 liefert nur Treffer mit eng verwandter Bedeutung. Beginne mit dem Standard.

**Vector Limit** zählt nur Treffer über die Bedeutung. Deine normalen Token-Budgets gelten weiterhin.

## Neu vektorisieren, löschen und auslassen

- **Re-vectorize N entries** erscheint, wenn jeder Eintrag einen Vektor hat. Die Schaltfläche berechnet nach deiner Bestätigung alle Vektoren neu.
- **Re-vectorize all** erscheint, wenn manche Einträge Vektoren haben und andere nicht. Damit baust du alles in einem Durchlauf neu auf.
- **Delete vectors** entfernt nur die gespeicherten Vektoren. Eintragstexte und Schlüsselwörter bleiben, und die Schlüsselwörter funktionieren weiter.
- **No Vector** (kein Vektor) an einem Eintrag lässt ihn aus. Laut seinem Hilfetext überspringt das Vektorisieren aller Einträge diesen Eintrag und entfernt ein gespeichertes Embedding. Der Eintrag wird weiterhin über Schlüsselwörter aktiv.

### Nach einem Wechsel des Embedding-Modells

Gespeicherte Vektoren gehören zu dem Modell, das sie erzeugt hat. Nutze nach einem Modellwechsel **Re-vectorize N entries** oder **Re-vectorize all**, damit alle Einträge dasselbe Modell verwenden. Ein Durchlauf nur für fehlende Einträge, der eine andere Vektorgröße liefert, wird mit dieser Meldung abgelehnt: „Embedding dimensions changed. Use Re-vectorize all entries instead of only missing entries before switching embedding models.“

Während des Chats erstellt Marinara Embeddings deiner Nachrichten mit dem Embedding-Modell, das beim Modell des Chats eingestellt ist, oder dem Modell aus dessen **Embedding provider**. Legt das Modell des Chats keines von beiden fest, nutzt es die Quelle der Aufgabe **Embeddings** oder das eingebaute Modell. Einträge, die mit einem anderen Modell vektorisiert wurden, werden beim semantischen Abgleich übersprungen. Wurden Einträge mit einem anderen Modell als deinem **Embeddings**-Standard vektorisiert, warnt das Panel mit einer Anzahl und bietet **Re-vectorize with** diesem Modell an. Vektorisiere mit derselben Quelle, die du im Chat nutzt, und nach jedem Modellwechsel erneut.

## Semantische Suche und der Knowledge Router

Ist ein Lorebook vektorisiert, nutzt auch der Agent **Knowledge Router** Treffer über die Bedeutung, um seine Vorauswahl zusammenzustellen. Ohne Vektoren nutzt er nur Schlüsselwort-Treffer. Siehe [Wissensquellen: die Agenten Knowledge Retrieval und Knowledge Router](../agents/knowledge-sources.md).

## Verwandte Anleitungen

- [Lorebooks – Überblick](overview.md)
- [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md)
- [Eingebautes Modell einrichten](../connections/local-model.md)
- [Wissensquellen: die Agenten Knowledge Retrieval und Knowledge Router](../agents/knowledge-sources.md)
