# Chat-Hintergründe

In der Hintergrund-Bibliothek liegen Bilder, die du hochlädst und von Hand hinter deinen Chat legst. Der **Background**-Agent (Hintergrund), der dir in jedem Zug einen Szenen-Hintergrund aussucht, steht unter [Roleplay-Hintergründe](../roleplay/backgrounds.md). Wie du Hintergründe per KI aus der Gallery erzeugst, steht unter [Szenen-Hintergründe und die Gallery](../media/scene-backgrounds.md).

Ein Chat-Hintergrund erscheint in allen Chat-Modi. In Conversation-Chats gehst du zu **Settings → Appearance → Conversation Presentation**. Dort tönst du das Bild mit **Conversation gradient** (Conversation-Farbverlauf) und legst mit **Conversation background image opacity** (Deckkraft des Hintergrundbilds in Conversation) fest, wie stark es durchscheint. Siehe [Darstellungseinstellungen](appearance-settings.md).

<a id="where-to-find-backgrounds"></a>
<a id="pick-a-background-for-the-current-chat"></a>

## Den Hintergrund eines Chats ändern

Bevor du anfängst: Öffne den Chat, den du ändern willst. Der Hintergrund, den du wählst, gilt für diesen Chat.

1. Öffne **Einstellungen → Darstellung → Hintergründe**. Die Auswahl zeigt eine Vorschau des aktuellen Hintergrunds oder **Standardhintergrund**, wenn keiner gewählt ist. Darunter liegen unter **Zuletzt verwendet** bis zu drei Hintergründe, die du mit einem Tipp wählst.
2. Klick auf **Choose from library**. Das Fenster **Hintergrundbibliothek** öffnet sich.
3. Klick auf ein Vorschaubild. Ein Häkchen erscheint, das Bild wird zum Hintergrund dieses Chats, und das Fenster schließt sich.

Um den Standardhintergrund wiederherzustellen, klick in der Vorschau auf **Auf Standard zurücksetzen** oder erneut auf das ausgewählte Vorschaubild. Um ein eigenes Bild zu nutzen, importiere es zuerst (siehe [Einen Hintergrund importieren](#import-a-background)).

Im Bereich **Hintergründe** findest du außerdem den Schieberegler **Hintergrundunschärfe** und die Einstellung **Hintergründe der Chatliste** (siehe [Darstellungseinstellungen](appearance-settings.md#backgrounds)).

## Die Hintergrund-Bibliothek

Die Bibliothek zeigt Bilder, die du hochgeladen hast, zusammen mit Bildern, die Marinara mitbringt. Jedes Bild trägt eine Beschriftung.

| Beschriftung | Bedeutung |
| --- | --- |
| **My upload** | Ein Bild, das du hochgeladen hast. Du kannst es umbenennen, taggen und löschen. |
| **Game asset** | Ein mitgeliefertes Bild. Es ist schreibgeschützt: kein Umbenennen, keine Tags, kein Löschen. |

Die Schaltflächen unter **Filter by source** (nach Herkunft filtern) – **All sources**, **My uploads**, **Game assets** und **Characters** (Hintergründe aus den Galerien von Charakteren und Personas) – zeigen, wie viele Bilder jeweils dazugehören.

<a id="import-a-background"></a>

### Einen Hintergrund importieren

1. Suche im Fenster **Background library** neben dem Suchfeld **Import Backgrounds** (Hintergründe importieren).
2. Tippe oder klick darauf und wähle Bilddateien aus. Du kannst mehrere auf einmal wählen. Am Computer kannst du Dateien auch darauf ziehen.
3. Warte. Solange der Import läuft, zeigt das Feld **Importing…** an.

Die neuen Bilder erscheinen im Raster mit der Beschriftung **My upload**.

Jede Datei muss JPG, PNG, GIF, WebP oder AVIF sein und darf bis zu 20 MB groß sein. Marinara prüft, was in der Datei steckt, nicht ihren Namen. Eine Datei, die kein Bild ist und auf `.png` umbenannt wurde, wird abgelehnt.

### Suchen und filtern

- **Search backgrounds** (Hintergründe suchen) filtert nach Name, Tag oder Herkunft. Eine Zählzeile zeigt, wie viele Treffer es gibt, etwa „3 of 20 backgrounds“. Ein Klick auf das X im Feld leert die Suche.
- **Sort backgrounds** (Hintergründe sortieren) bietet **Manual order** (manuelle Reihenfolge), **A-Z**, **Z-A**, **Newest** und **Oldest**. Bei **Manual order** ziehst du die Bilder in die gewünschte Reihenfolge oder drückst auf einem fokussierten Bild <kbd>Alt</kbd>+<kbd>Pfeil nach oben</kbd> oder <kbd>Alt</kbd>+<kbd>Pfeil nach unten</kbd>.
- Die Ordner-Chips **All folders** (alle Ordner), **Favorites** (Favoriten) und **Unfiled** (ohne Ordner) sowie je ein Chip pro Ordner filtern nach Ordner.
- Unter den Tags hebt **All** alle Tag-Filter auf. Klapp **Tags** auf und wähle ein oder mehrere Tags (Schlagwörter). Mit **All (AND)** (alle, UND), dem Standard, muss ein Bild alle gewählten Tags haben. Mit **Any (OR)** (eines, ODER) reicht eines.

Klick auf den Stern an einem Bild, um es deinen Favoriten hinzuzufügen. Am Standard-Hintergrund ändert das nichts.

### Hintergründe in Ordnern sortieren

Ordner sortieren die Bibliothek, ohne die Bilddateien zu verschieben oder auszublenden.

1. Klick auf **New Folder** (Neuer Ordner), gib einen Namen ein und klick auf **Add** (Hinzufügen).
2. Tippe bei einem Bild auf die Schaltfläche **Move to folder** (in Ordner verschieben) und wähle den Ordner. Oder zieh das Bild auf einen Ordner-Chip. Auf Handy oder Tablet hältst du das Bild gedrückt und ziehst es dann.
3. Um ein Bild zurückzuholen, zieh es auf **Unfiled**.
4. Wähle einen Ordner-Chip, um die Schaltflächen Stift (**Rename folder**, Ordner umbenennen) und Papierkorb (**Delete folder**, Ordner löschen) einzublenden.

Löschst du einen Ordner, wandern seine Bilder zurück nach **Unfiled**; gelöscht werden sie nicht. Ordner werden auf dem Server gespeichert und in Backups aufgenommen. Der **Background**-Agent sieht weiterhin jeden Hintergrund, auch die in Ordnern.

### Einen Hintergrund umbenennen

Umbenennen lassen sich nur Bilder mit der Beschriftung **My upload**.

1. Klick auf dem Bild auf den Stift (**Rename background**, Hintergrund umbenennen).
2. Gib den neuen Namen ein. Die Dateiendung brauchst du nicht.
3. Klick auf **Save** (Speichern).

### Einen Hintergrund taggen

Taggen lassen sich nur Bilder mit der Beschriftung **My upload**.

1. Klick auf dem Bild auf das Tag-Symbol (**Edit tags**, Tags bearbeiten).
2. Gib in **Add tag…** ein Tag ein. Marinara schlägt Tags vor, die du schon verwendet hast.
3. Drück <kbd>Enter</kbd> oder klick auf **Add**.

Um ein Tag zu entfernen, klick bei geöffneter Tag-Bearbeitung darauf.

<a id="download-a-background"></a>

### Einen Hintergrund herunterladen

Klick an einem beliebigen Bild auf das Download-Symbol (**Download background**, Hintergrund herunterladen), auch bei mitgelieferten Bildern. Auf iPhone oder iPad öffnet sich das Teilen-Menü. Öffnet es sich nicht, tippe in der eingeblendeten Meldung auf **Save file** (Datei speichern).

### Einen Hintergrund löschen

Löschen lassen sich nur Bilder mit der Beschriftung **My upload**.

1. Klick auf dem Bild auf das Papierkorb-Symbol (**Delete background**, Hintergrund löschen).
2. Bestätige das Löschen.

War es der aktuelle Chat-Hintergrund oder der Standard-Hintergrund für Roleplay, wechselt Marinara zurück zum mitgelieferten Standard.

## Einen Standard-Hintergrund für Roleplay festlegen

Der Standard-Hintergrund für Roleplay ist das Bild, mit dem jeder neue Roleplay-Chat startet.

1. Suche das Bild im Fenster **Background library**.
2. Klick auf sein Stecknadel-Symbol (**Set as default for new Roleplay chats**, als Standard für neue Roleplay-Chats festlegen).

Auf dem Vorschaubild erscheint die Beschriftung **Default**. Um das rückgängig zu machen, klick erneut auf die Stecknadel dieses Bilds oder auf **Reset Roleplay default** (Roleplay-Standard zurücksetzen) über dem Raster. Diese Schaltfläche erscheint nur, wenn dein Standard vom mitgelieferten abweicht.

## Background Blur

**Background Blur** zeichnet den Hintergrund hinter dem Chat weich, damit der Text besser lesbar ist. Die Einstellung gilt für Hintergründe in allen Chat-Modi.

1. Suche im Abschnitt **Backgrounds** den Schieberegler **Background Blur**.
2. Zieh ihn auf einen Wert von 0 bis 24. Je höher der Wert, desto stärker die Unschärfe.

Bei 0 zeigt er **Off**, und die Hintergründe bleiben scharf. Der Standard ist 0.

## Wo die Hintergrund-Auswahl gespeichert wird

| Einstellung | Gespeichert |
| --- | --- |
| Das Hintergrundbild, das du für einen Chat wählst | Mit diesem Chat auf dem Server. Du siehst ihn auf jedem Gerät, auf dem du den Chat öffnest. |
| Ordner und ihre Zuordnungen | Auf dem Server, zusammen mit der Bibliothek. |
| Der Standardhintergrund für Roleplay und **Background Blur** | In deinen App-Einstellungen. Sie werden mit anderen Browsern und Geräten synchronisiert, die denselben Server nutzen. |

Wie die Synchronisierung insgesamt funktioniert, steht unter [Wie Einstellungen zwischen Geräten synchronisiert werden](../settings/settings-overview.md#how-settings-sync-across-devices).

## Verwandte Anleitungen

- [Roleplay-Hintergründe](../roleplay/backgrounds.md): der Background-Agent, der in jedem Zug einen Szenen-Hintergrund aussucht.
- [Szenen-Hintergründe und die Gallery](../media/scene-backgrounds.md): KI-generierte Szenen-Hintergründe aus der Gallery. Sie werden auch in dieser Bibliothek gespeichert.
- [Darstellungseinstellungen](appearance-settings.md): der komplette Tab **Appearance**.
