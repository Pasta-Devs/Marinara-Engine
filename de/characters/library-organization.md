# Die Charakter-Bibliothek organisieren

Das Panel **Characters** (Charaktere) ist die Liste in der Seitenleiste mit jedem Charakter, den du erstellt oder importiert hast. Darin suchst und sortierst du, gruppierst Charaktere in Ordner, markierst Favoriten, filterst nach Tags und exportierst oder löschst mehrere Charaktere auf einmal.

## Das Panel „Characters“

Oben im Panel hast du diese Möglichkeiten:

- Klick auf **Download** (Herunterladen), um den [Card browser](bot-browser.md) zu öffnen und Charaktere auf öffentlichen Seiten zu finden.
- Klick auf **Add** (Hinzufügen), um das Fenster **Create character** (Charakter erstellen) zu öffnen.
- Klick auf **Import / Export** (Importieren / Exportieren), um Charakterdateien zu importieren oder mehrere Charaktere zu exportieren. Siehe [Charakterkarten importieren und exportieren](import-export.md).
- Klick auf **More actions** (Weitere Aktionen; die Schaltfläche **⋯** neben dem Sortiermenü) und wähl **Select characters** (Charaktere auswählen), um den Auswahlmodus für Sammelaktionen einzuschalten.

Jede Zeile zeigt den Avatar, den Namen, optional eine Titelzeile, Ersteller und Version, bis zu 3 Tags und eine grobe Token-Schätzung. Ein kleines Stern-Abzeichen kennzeichnet einen Favoriten. Zeigst du auf eine Zeile, erscheinen **Duplicate** (Duplizieren) und **Delete** (Löschen). Hast du viele Charaktere, klick unten auf **Load more** (Mehr laden), um die nächste Seite zu laden.

### Rasteransicht

Die Schaltflächen **List view** (Listenansicht) und **Grid view** (Rasteransicht) stehen am Ende der Überschrift **Characters** über der Liste. Marinara merkt sich deine Wahl für jedes Panel.

Das Raster zeigt für jeden Charakter ein Bild, mit mehr Spalten, je breiter das Panel ist. Mit dem Schieberegler **Picture size** (Bildgröße) neben den Schaltflächen machst du die Bilder kleiner oder größer, von 10 % bis 300 %. Die Schaltfläche **Full screen** (Vollbild) in der Kopfzeile des Panels öffnet das Raster über das ganze Fenster. Auf dem Handy gibt es diese Schaltfläche nicht. Mit **Escape** oder der Schließen-Schaltfläche kehrst du zurück. Auch das Öffnen eines Editors schließt es. Klick auf ein Bild, um die Karte größer zu sehen. Dort öffnet **Edit character** (Charakter bearbeiten) den Editor, und **Chat now** (Jetzt chatten) startet einen Chat.

### Das Panel „Characters“ schweben lassen (Computer)

Klick in der Kopfzeile des Panels auf **Float Characters** (Characters schweben lassen), die Bild-in-Bild-Schaltfläche, oder zieh kräftig an der Kopfzeile, um das Panel in einem eigenen Fenster neben deiner Arbeit zu öffnen. Ist das Panel breit gezogen, zeigt die Liste ihre Zeilen in zwei Spalten, in einem sehr breiten Fenster in drei. Verschieben, Andocken und Schließen funktionieren wie bei Settings: Siehe [Ein Panel neben deiner Arbeit schweben lassen](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

<a id="search"></a>

## Suche

Tippe in das Suchfeld oben. Der Platzhaltertext lautet **Search characters/tags** (Charaktere/Tags durchsuchen). Einfacher Text wird ohne Rücksicht auf Groß- und Kleinschreibung mit Name, Titel, Beschreibung und Tags eines Charakters abgeglichen. Tippst du `knight`, erscheint jeder Charakter, bei dem „knight“ in einem dieser Felder steht.

| Suche | Was sie findet |
| --- | --- |
| `male genshin` oder `male,genshin` | Karten mit beiden exakten Tags. |
| `male "Modern AU"` | Setz ein Tag mit Leerzeichen oder Kommas in Anführungszeichen. |
| `-tag:"slow burn"` | Blendet jede Karte mit diesem Tag aus, auch wenn der Rest deiner Suche passt. |
| `-vampire` | Dasselbe für ein Tag aus einem Wort. Die Anführungszeichen kannst du weglassen. |
| `mage -tag:"villain"` | Karten, die zu „mage“ passen, ohne die mit „villain“ getaggten. |

Gewöhnliche Phrasensuchen funktionieren weiterhin. Dieselbe Suche funktioniert auch für Personas.

## Sortierung

Wähle im Sortier-Dropdown neben dem Suchfeld eine Reihenfolge.

| Option | Wirkung |
| --- | --- |
| **Manual order** (manuelle Reihenfolge) | Die Reihenfolge, die du selbst festlegst. |
| **A-Z** | Namen von A bis Z. |
| **Z-A** | Namen von Z bis A. |
| **Newest** | Zuletzt erstellte zuerst. |
| **Oldest** | Zuerst erstellte zuerst. |
| **Favorites** | Favoriten zuerst, dann der Rest. |
| **Most tokens** (meiste Tokens) | Größte Karten zuerst, nach der geschätzten Größe in jeder Zeile. Ordner werden nach der Gesamtgröße ihrer Karten sortiert. |
| **Fewest tokens** (wenigste Tokens) | Kleinste Karten zuerst. |

Die Sortierung nach Größe hilft dir, Karten zu finden, die du kürzen oder ausbauen möchtest. Die Zahl schätzt den Umfang des Kartentexts selbst und stammt nicht vom Tokenizer deines Modells. Personas, Lorebooks und Prompt-Presets bieten dieselben beiden Sortierungen.

Für eine manuelle Reihenfolge ziehst du eine Zeile nach oben oder unten oder drückst auf einer fokussierten Zeile <kbd>Alt</kbd>+<kbd>Up</kbd> oder <kbd>Alt</kbd>+<kbd>Down</kbd>. Beides stellt die Sortierung auf **Manual order** um.

## Ordner

Ordner gruppieren verwandte Charaktere, etwa nach Geschichte oder Serie, sodass sich eine lange Liste leichter überblicken lässt. Sie sind optional.

1. Klick auf **New folder** (Neuer Ordner), gib einen Namen ein und klick auf **Create** (Erstellen).
2. Später umbenennen kannst du ihn per Doppelklick oder doppeltem Tippen darauf, oder du wählst ihn aus und drückst <kbd>F2</kbd>. Tipp den neuen Namen ein und drück <kbd>Enter</kbd>.
3. Zieh eine Charakterzeile auf den Ordner, um den Charakter hineinzulegen. Sobald es einen Ordner gibt, erscheint der Hinweis **Drag and drop characters to folders, double-click or double-tap to rename**.

Um einen Charakter wieder herauszunehmen, zeig im Ordner auf seine Zeile und klick auf die Schaltfläche zum Entfernen aus dem Ordner, oder zieh ihn heraus. Ein Klick auf einen Ordner klappt ihn auf oder zu. Die Zahl neben seinem Namen zeigt, wie viele Charaktere darin liegen.

Auf einem Touchscreen hältst du eine Zeile gedrückt, um sie aufzunehmen, und ziehst sie dann. Eine normale Wischbewegung scrollt weiterhin.

Um mehrere auf einmal zu verschieben, hältst du eine Zeile und tippst mit einem zweiten Finger auf weitere Zeilen, um sie zu einem Stapel hinzuzufügen. Zieh den Stapel dann auf einen Ordner.

Um einen Ordner zu löschen, zeig auf ihn und klick auf seine Papierkorb-Schaltfläche. Bei einem Ordner mit Charakteren kommt eine Rückfrage: **Delete "name"? Its N characters will stay in the library and move out of the folder.** Ein leerer Ordner verschwindet sofort. Das Löschen eines Ordners löscht nie die Charaktere darin.

<a id="folders-inside-folders"></a>

### Ordner in Ordnern

Ein Ordner kann weitere Ordner enthalten, bis zu sechs Ebenen tief. Ein Ordner **Fantasy** kann zum Beispiel für jede Serie einen eigenen Ordner enthalten. Auf dieselbe Weise lassen sich Ordner in den Panels Characters, Personas, Lorebooks, Agents und Presets verschachteln, ebenso in **Verbindungen** und in der Chatliste.

- Um einen Ordner in einem anderen anzulegen, zeig auf den anderen Ordner, klick auf **New subfolder** (Neuer Unterordner) und tipp einen Namen ein. In **Connections** stehen **New subfolder** und **Move folder** (Ordner verschieben) im Menü **⋯** des Ordners.
- Um einen Ordner in einen anderen zu legen, zieh ihn auf den Namen dieses Ordners. Lässt du ihn stattdessen über oder unter einem Ordner los, landet er neben diesem Ordner auf derselben Ebene.
- Oder zeig auf den Ordner, klick auf **Move folder** und wähl, wohin er soll. **Top level** (oberste Ebene) nimmt ihn aus allen Ordnern heraus. Regex-, Tool- und Profilordner lassen sich nur mit **Move folder** verschieben.

Klappst du einen Ordner zu, werden auch die Ordner darin ausgeblendet. Die Zahl neben einem Ordner zählt die Einträge darin und in seinen Unterordnern. Eine Suche klappt jeden Ordner auf, der auf dem Weg zu einem Treffer liegt. Auch Auswahllisten wie die Preset- und die Lorebook-Auswahl in den Einstellungen eines Chats zeigen Unterordner unter dem Ordner, in dem sie liegen.

Löschst du einen Ordner, der in einem anderen liegt, wandert sein Inhalt samt Unterordnern in den Ordner darüber. Löschst du einen Ordner auf der obersten Ebene, wandern seine Unterordner auf die oberste Ebene.

Ein Ordner kann weder in sich selbst noch in einen seiner eigenen Unterordner wandern, und mehr als sechs Ebenen sind nicht möglich. Versuchst du es, sagt dir Marinara, warum es nicht geht.

### Einen Ordner als Besetzungsliste für Gruppenchats nutzen

Jeder Ordner ist zugleich eine gespeicherte Besetzungsliste für Gruppenchats. Richtest du einen Chat mit mehreren Charakteren ein, fügt **Alle hinzufügen** bei einem Ordner in der Charakterauswahl alle Charaktere darin in einem Schritt hinzu. Siehe [Gruppenchats und Gruppen-Conversations](../chats/group-chats.md).

## Favoriten und Tags

### Favoriten

Öffne einen Charakter und klick auf seinen Stern **Favorite** (Favorit), um ihn ein- oder auszuschalten. In der Panel-Liste lässt er sich nicht setzen. Favoriten tragen ein kleines Stern-Abzeichen. Unter dem Suchfeld filtern drei Schaltflächen die Liste:

- **All** zeigt alle Charaktere.
- **Favs** zeigt nur Favoriten.
- **Non-favs** zeigt nur Charaktere, die keine Favoriten sind.

Du kannst auch im Sortier-Dropdown **Favorites** wählen, um Favoriten nach oben zu holen.

### Tags

Tags sind Schlagwörter wie `fantasy` oder `slow burn`. Du legst sie im Charakter-Editor an. Siehe [Grundlagen](creating-and-editing-characters.md#basics). Klick im Panel in einer beliebigen Zeile auf einen Tag-Chip, um die Liste auf Charaktere mit diesem Tag zu filtern.

Haben deine Charaktere Tags, erscheint eine Schaltfläche **Tags** mit einer Anzahl, etwa **Tags (12)**. Klick darauf, um die vollständige Liste zu öffnen:

- Klick auf ein Tag, um es als Filter aufzunehmen. Ein zweiter Klick schließt es aus, ein dritter hebt es auf.
- Sind mehrere Tags aufgenommen, zeigt **All (AND)** (der Standard) Charaktere, die alle davon haben. **Any (OR)** zeigt Charaktere, die mindestens eines haben.
- Klick auf die Papierkorb-Schaltfläche an einem Tag, um dieses Tag bei jedem Charakter zu löschen, der es hat. Vorher kommt eine Rückfrage: **Remove tag "name" from all characters?**
- **Clear** (Zurücksetzen) erscheint, sobald ein Tag-Filter aktiv ist. Klick darauf, um die Tag-Filter zu leeren.

Du kannst ein Tag auch mit `-tag:` im Suchfeld ausschließen, wie unter [Suche](#search) gezeigt.

<a id="export-or-delete-many-characters"></a>

## Mehrere Charaktere exportieren oder löschen

1. Klick auf **More actions** (die Schaltfläche **⋯** neben dem Sortiermenü) und dann auf **Select characters**. In jeder Zeile erscheint ein Kontrollkästchen.
2. Klick die gewünschten Charaktere an. Die Panel-Kopfzeile zeigt, wie viele ausgewählt sind.
3. Nutze die Aktionsleiste am unteren Rand.

Die Aktionsleiste hat diese Schaltflächen:

- **Move** (Verschieben) legt die ausgewählten Charaktere in einen Ordner.
- **Tags** fügt bei allen Tags hinzu, entfernt sie oder benennt sie um.
- **Exportieren** öffnet das Fenster **Charakter exportieren**, in dem du ein Format wählst. Marinara lädt eine ZIP-Datei mit einer Datei pro Charakter herunter oder nur die Datei dieses Charakters, wenn nur einer ausgewählt ist. Siehe [Mehrere Charaktere auf einmal exportieren](import-export.md#export-many-characters-at-once).
- **Delete** entfernt die ausgewählten Charaktere. Vorher kommt eine Rückfrage: **Delete N characters?**

Im Auswahlmodus kannst du die ausgewählten Charaktere auch gemeinsam in einen Ordner ziehen. Zu den Dateiformaten siehe [Charakterkarten importieren und exportieren](import-export.md).

## Verwandte Anleitungen

- [Charakterkarten importieren und exportieren](import-export.md)
- [Charaktere anlegen und bearbeiten](creating-and-editing-characters.md)
- [Gruppenchats und Gruppen-Conversations](../chats/group-chats.md)
