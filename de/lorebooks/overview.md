# Lorebooks – Überblick

Ein Lorebook ist eine Sammlung von Fakten über deine Welt, die die KI liest, sobald ihre Schlüsselwörter im Chat auftauchen. Nutze eines für Orte, Fraktionen, Vorgeschichten und Regeln, damit du sie nicht in jeder Nachricht wiederholen musst.

Jedes Lorebook enthält Einträge. Ein Eintrag hat auslösende Schlüsselwörter und einen Textblock. Taucht ein Schlüsselwort im jüngsten Chatverlauf auf, fügt Marinara den Text des Eintrags in den Prompt ein, also in den Text, der für eine Antwort an das Modell geht. In anderen Tools heißen Lorebooks auch World Info.

Ein Beispiel: Ein Eintrag mit dem Schlüsselwort `Eldoria` und dem folgenden Text sorgt dafür, dass die KI die Stadt kennt, sobald jemand sie erwähnt.

```text
Eldoria is a rainy port city ruled by a council of nine merchants.
```

Der Abgleich über Schlüsselwörter funktioniert mit jedem Modell und braucht keine Einrichtung. Wie du nach Bedeutung statt nach exakten Wörtern abgleichst, steht unter [Semantische Suche für Lorebooks](semantic-search.md).

## Ein Lorebook anlegen und einen Eintrag hinzufügen

1. Öffne das Panel **Lorebooks** über die obere Leiste.
2. Klick auf **Add** (Hinzufügen, das Plus-Symbol). Das Fenster **Lorebook erstellen** öffnet sich.
3. Gib im Feld **Name** einen Namen ein. Dieses Feld ist Pflicht.
4. Ergänze bei Bedarf eine **Description** (Beschreibung).
5. Wähle eine **Category** (Kategorie). Der Standard ist **Other**. Willst du dieses Lorebook mit einem Charakter verknüpfen, wähle **Character**, denn die Auswahl beim Charakter listet nur diese Kategorie.
6. Optional: Schalte **Vektoren** ein, damit Einträge nach dem Vektorisieren auch über ihre Bedeutung passen können. Der Anfangswert richtet sich nach **Settings → Advanced → Features → Vectors on for new lorebooks**. Solange du ihn nicht änderst, ist er aus. Siehe [Semantische Suche für Lorebooks](semantic-search.md).
7. Klick auf **Lorebook erstellen**. Das neue Lorebook erscheint in der Liste.
8. Klick auf die Zeile des Lorebooks. Der ganzseitige Editor öffnet sich.
9. Klick auf den Tab **Entries** (Einträge).
10. Klick auf **Add entry** (Eintrag hinzufügen). Eine neue, leere Eintragszeile erscheint.
11. Gib in der Zeile einen Namen ein, etwa `Eldoria`, und klick dann auf die Zeile, um sie zu öffnen.
12. Gib in **Primary keys** (Hauptschlüsselwörter) `Eldoria` ein und drück <kbd>Enter</kbd>.
13. Schreib in **Content** (Inhalt) den Text für die KI.

Kurz nachdem du aufhörst zu tippen, speichert sich der Eintrag automatisch, und du siehst **Saved automatically**. Ab jetzt kommt der Eintrag in den Prompt, sobald sein Schlüsselwort passt. Schlüsselwörter, Position und Timing erklärt [Lorebook-Einträge: Schlüsselwörter, Position und Timing](entries.md).

Wenn es nicht funktioniert hat: Prüf, ob das Lorebook im Chat aktiv ist (siehe unten), ob sein Schalter **Enabled** (Aktiviert) an ist und ob das Schlüsselwort in den letzten Nachrichten vorkommt. Marinara durchsucht nur so viele Nachrichten, wie die Einstellung **Scan depth** angibt.

## Ein Lorebook in einem Chat aktiv machen

Die KI bekommt die Einträge eines Lorebooks nur, wenn das Lorebook im geöffneten Chat aktiv ist. Dafür gibt es drei Wege.

| Weg | Wo du ihn einstellst | Aktiv in |
| --- | --- | --- |
| Global | Schalter **Global** im Tab **Overview** (Übersicht) des Lorebooks | Jedem Chat |
| Verknüpft | Tab **Overview** des Lorebooks oder Charakter- bzw. Persona-Editor | Chats mit diesem Charakter oder dieser Persona |
| Zu einem Chat hinzugefügt | **Chat settings → Lorebooks** oder die Chat-Schaltfläche in einer Zeile des Panels **Lorebooks** | Nur diesem Chat |

Ein Lorebook kann nicht zugleich global und verknüpft sein. Schaltest du **Global** ein, entfernt Marinara beim Speichern seine Charakter- und Persona-Verknüpfungen.

Um einem anderen Lorebook dieselben Verknüpfungen zu geben, klick im Tab **Übersicht** auf **Copy links**, öffne das andere Lorebook, klick auf **Paste links** und speichere. Beim Einfügen werden dessen vorhandene Verknüpfungen ergänzt.

Auch ein aktives Lorebook braucht einen eingeschalteten Schalter **Enabled**. Wie du Lorebooks verknüpfst, steht unter [Lorebooks mit Charakteren und Personas verknüpfen](linking-to-characters.md).

## Die Einstellungen im Tab Overview

Öffne ein Lorebook und klick auf **Overview**, um festzulegen, wie sich das ganze Lorebook verhält.

| Einstellung | Was sie bewirkt | Standard |
| --- | --- | --- |
| **Scan depth** | Wie viele der letzten Nachrichten Marinara auf Schlüsselwörter prüft. 0 durchsucht den ganzen Chat. | 2 |
| **Token budget** | Die Höchstzahl an Tokens, die dieses Lorebook zu einer Antwort beisteuern kann. 0 bedeutet keine Grenze. | 2048 |
| **Entry limit** | Die Höchstzahl an Einträgen, die dieses Lorebook zu einer Antwort beisteuern kann. Bereich 1 bis 1000. | 100 |
| **Max depth** | Zusätzliche Durchläufe für die Rekursion. Erscheint nur, wenn **Recursive** an ist. Bereich 1 bis 10. | 3 |

Tokens sind kleine Textstücke, die Modelle zählen; im Englischen entspricht ein Token etwa drei Vierteln eines Worts. Was jede Grenze bewirkt und was Rekursion bedeutet, steht unter [Token-Budgets und Rekursion bei Lorebooks](token-budgets.md).

Der Tab hat außerdem diese Schalter.

- **Enabled** schaltet das ganze Lorebook ein oder aus. Standardmäßig ist es an.
- **Global** macht das Lorebook in jedem Chat aktiv.
- **Recursive** erlaubt, dass der Text eines aktivierten Eintrags weitere Einträge auslöst. Standardmäßig ist es aus.
- **Vektoren** erlaubt Einträgen, auch über ihre Bedeutung zu passen. Ein neues Lorebook beginnt mit dem Wert von **Vectors on for new lorebooks** unter **Settings → Advanced → Features** (standardmäßig aus) oder mit deiner Auswahl im Fenster **Lorebook erstellen**. Schlüsselwörter funktionieren in jedem Fall.

Das Panel **Semantic search (embeddings)** unter den Schaltern beschreibt [Semantische Suche für Lorebooks](semantic-search.md).

## Einem Lorebook ein Bild geben

Das Bild erscheint im Panel **Lorebooks** und in der Lorebook-Auswahl.

1. Öffne das Lorebook und bleib im Tab **Overview** (Übersicht). **Image** (Bild) ist der erste Abschnitt.
2. Klick auf **Upload image** (Bild hochladen) und wähl eine Datei oder klick auf **Generate with AI** (Mit KI generieren), um mit deiner Verbindung für Bildgenerierung ein Titelbild zu erstellen. **Generate with AI** ist ausgegraut, bis du eine solche Verbindung einrichtest.
3. Zieh das Quadrat auf dem Bild an die gewünschte Stelle und ändere seine Größe an den Ecken. Die runde Vorschau zeigt das Ergebnis.
4. Klick auf **Save** (Speichern).

Ein neues Bild ist zunächst unbeschnitten. Um das Bild zu entfernen, klick auf **Remove** (Entfernen).

## Das Lorebooks-Panel

Oben im Panel öffnet **Download** (Herunterladen) den Card browser mit Lorebooks zum Herunterladen (siehe [Lorebooks importieren und exportieren](import-export.md#download-a-lorebook-from-chub)).

Darunter sitzen zwei Schaltflächen.

- **Add** öffnet das Fenster **Lorebook erstellen**.
- **Import / Export** importiert Lorebook-Dateien oder exportiert Lorebooks. Siehe [Lorebooks importieren und exportieren](import-export.md).
- **More actions** (Weitere Aktionen, die drei Punkte) enthält **Select lorebooks** (Lorebooks auswählen). Damit schaltest du die Mehrfachauswahl ein und kannst mehrere Lorebooks auf einmal mit **Aktivieren**, **Deaktivieren**, **Move** (Verschieben), **Export** (Exportieren) oder **Delete** (Löschen) bearbeiten.

Unter den Schaltflächen:

- **Search lorebooks** (Lorebooks durchsuchen) filtert nach Name, Beschreibung, verknüpften Charakter- oder Persona-Namen und Tags (Schlagwörtern).
- **Sort order** (Sortierreihenfolge) bietet **Manual order** (manuelle Reihenfolge), **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** (meiste Tokens) und **Fewest tokens** (wenigste Tokens). Die Sortierung nach Größe berücksichtigt die geschätzte Größe aller Einträge eines Lorebooks, auch der deaktivierten. Jede Zeile zeigt den geschätzten Wert. Mit **Manual order** ziehst du die Lorebooks an ihren Platz oder nutzt <kbd>Alt</kbd>+<kbd>Up</kbd> und <kbd>Alt</kbd>+<kbd>Down</kbd>.
- **New folder** (Neuer Ordner) legt einen Bibliotheksordner an. Zieh ein Lorebook darauf. Auf dem Handy hältst du das Lorebook gedrückt und ziehst es dann. Diese Ordner sind unabhängig von den Eintragsordnern innerhalb eines Lorebooks. Ordner können weitere Ordner enthalten: Siehe [Ordner in Ordnern](../characters/library-organization.md#folders-inside-folders).

Jede Zeile hat eine Schaltfläche, die das Lorebook zum offenen Chat hinzufügt, sowie **Copy** (Kopieren; dupliziert das Lorebook) und **Delete** (Löschen). Sie erscheinen, wenn du mit der Maus über die Zeile fährst, und sind auf Mobilgeräten immer sichtbar. Ein ausgeschaltetes Lorebook zeigt ein **OFF**-Badge. Klick auf das Bild, um es hochzuladen oder zu ersetzen.

### Rasteransicht

Die Schaltflächen **List view** (Listenansicht) und **Grid view** (Rasteransicht) stehen am Ende der Überschrift **Lorebooks** über der Liste. Das Raster zeigt für jedes Lorebook ein Bild, mit mehr Spalten, je breiter das Panel ist. Mit dem Schieberegler **Picture size** (Bildgröße) neben den Schaltflächen machst du die Bilder kleiner oder größer, von 10 % bis 300 %. Die Schaltfläche **Full screen** (Vollbild) in der Kopfzeile des Panels öffnet das Raster über das ganze Fenster. Auf dem Handy gibt es diese Schaltfläche nicht. Mit **Escape** oder der Schließen-Schaltfläche kehrst du zurück. Auch das Öffnen eines Editors schließt es.

Klick auf ein Bild, um das Lorebook größer zu sehen. **Edit lorebook** (Lorebook bearbeiten) öffnet den Editor. **Active** (Aktiv) schaltet das Lorebook wie der Schalter **Enabled** für alle Chats ein oder aus.

### Das Lorebooks-Panel schweben lassen (Computer)

Klick in der Kopfzeile des Panels auf **Float Lorebooks** (Lorebooks schweben lassen), die Bild-in-Bild-Schaltfläche, oder zieh kräftig an der Kopfzeile, um das Panel in einem eigenen Fenster neben deiner Arbeit zu öffnen. Ist das Panel breit gezogen, zeigt die Liste ihre Zeilen in zwei Spalten, in einem sehr breiten Fenster in drei. Verschieben, Andocken und Schließen funktionieren wie bei Settings: Siehe [Ein Panel neben deiner Arbeit schweben lassen](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

### Kategorien

Eine Kategorie ist eine Beschriftung für deine Bibliothek. Sie ändert nichts daran, wann das Lorebook aktiv wird. Die Tabs sind **All**, **Active** (Lorebooks, die für den geöffneten Chat relevant sind), **World**, **Character**, **NPC**, **Spellbook** und **Other**. Die Kategorie eines Lorebooks änderst du in seinem Tab **Overview**, wo **Other** **Uncategorized** heißt.

## Ein Lorebook-Set speichern

Ein Lorebook-Set ist eine benannte Gruppe von Lorebooks, die du zusammen nutzt, etwa die Lorebooks für eine Welt. Du wählst die ganze Gruppe auf einmal statt jedes Lorebook einzeln. Ein Set verweist auf deine Lorebooks und kopiert sie nicht.

1. Klick im Panel **Lorebooks** auf **New set** (neues Set). Das neue Set öffnet sich unter **Lorebook sets** (Lorebook-Sets).
2. Gib im Feld **Set name** (Name des Sets) einen Namen ein.
3. Klick auf **Choose lorebooks** (Lorebooks auswählen) und hak die Lorebooks für das Set an. Jede Änderung wird automatisch gespeichert.

Um ein Set später zu bearbeiten, klick unter **Lorebook sets** darauf. Seine Schaltfläche **Delete set** (Set löschen) entfernt das Set, und seine Lorebooks bleiben in deiner Bibliothek. Ein Lorebook, das du löschst, verschwindet aus jedem Set.

Ein Set wählst du im Feld **Use a saved set** (gespeichertes Set verwenden) aus, das über **Choose lorebooks** steht. Das Feld erscheint, sobald du ein Set hast, an diesen Stellen:

- Im Schritt **Attach lorebooks** (Lorebooks anhängen) eines neuen Roleplay-Chats.
- Bei den festen Quell-Lorebooks eines Agenten, etwa bei Knowledge Router. Siehe [Wissensquellen: die Agenten Knowledge Retrieval und Knowledge Router](../agents/knowledge-sources.md#choose-the-sources).

Wählst du ein Set, ersetzt es die dort gewählten Lorebooks. Danach kannst du für diesen Chat oder Agenten Lorebooks hinzufügen oder entfernen, ohne dass sich das gespeicherte Set ändert.

## Verwandte Anleitungen

- [Lorebook-Einträge: Schlüsselwörter, Position und Timing](entries.md)
- [Token-Budgets und Rekursion bei Lorebooks](token-budgets.md)
- [Semantische Suche für Lorebooks](semantic-search.md)
- [Lorebooks mit Charakteren und Personas verknüpfen](linking-to-characters.md)
- [Lorebooks importieren und exportieren](import-export.md)
- [Wissensquellen: die Agenten Knowledge Retrieval und Knowledge Router](../agents/knowledge-sources.md)
