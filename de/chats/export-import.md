# Chats exportieren und importieren

Speichere einen Chat als Datei, gib ihn als lesbare Geschichte weiter oder lade eine Chat-Datei aus Marinara oder SillyTavern (eine andere Roleplay-Chat-App) wieder ein. Exportieren kannst du einen einzelnen Chat, einen Teil eines Chats oder viele Chats auf einmal.

<a id="file-formats-you-will-see"></a>

## Diese Dateiformate begegnen dir

| Format | Was es ist | Wieder importierbar? |
| --- | --- | --- |
| **JSONL** | JSON Lines, eine reine Textdatei mit einer Nachricht pro Zeile. Das Standardformat. | Ja |
| **Text** | Ein lesbares Transkript als `.txt`. | Nein |
| **Markdown** | Eine lesbare `.md`-Datei. Sie beginnt mit dem Namen des Chats und dem Zeitraum, den er abdeckt, und führt dann jede Nachricht unter dem Namen ihres Absenders auf. | Nein |
| **Story** | Eine gestaltete Webseite als `.html` mit Namen und Avatar jedes Absenders. Öffne sie im Browser, um sie zu lesen, weiterzugeben oder zu drucken. | Nein |

**Markdown**- und **Story**-Dateien lassen Systemnachrichten und vor dir verborgene Nachrichten weg. Der Chat-Import nimmt **JSONL**-Dateien an, einzeln oder in einer `.zip` verpackt. Exportiere deshalb als **JSONL**, wenn du den Chat später importieren möchtest.

Eine **JSONL**-Datei lässt ein paar Adressen weg, die mit dem Chat gespeichert sind: den Webhook des Discord-Mirrors, die DeepLX-Adresse, den DeepL-Key, die Intiface-Adresse und den Music-DJ-Ordner. Beim Import werden diese Adressen ebenfalls ignoriert. Trag sie in den **Chat-Einstellungen** des importierten Chats neu ein, wenn du sie nutzt.

Eine **JSONL**-Datei des ganzen Chats behält außerdem das Gedächtnis des Chats: die Erinnerungen von Memory recall in jedem Chat und in einem Roleplay-Chat die Szenenzusammenfassungen, Charaktererinnerungen und Einstellungen von Advanced memory. Der importierte Chat behält dieses Gedächtnis, egal ob du ihn in dieser oder einer anderen Installation importierst. Seine Charaktere werden zuerst über die ID zugeordnet, dann über den Namen. Die Datei enthält keine Suchvektoren, deshalb baut deine Embedding-Quelle sie nach dem Import im Hintergrund neu auf. Advanced memory ruft seine Szenen ab der ersten Antwort ab, und Erinnerungen von Memory recall werden abgerufen, sobald ihre Vektoren fertig sind. Ein Bereichsexport lässt das Gedächtnis weg.

## Einen einzelnen Chat exportieren

1. Öffne den Chat.
2. Öffne **Chat settings** und klapp **Chat branches** (Chat-Verzweigungen) unter **Chat name** auf. Die Export-Schaltflächen liegen in diesem Abschnitt, auch wenn der Chat nur eine Verzweigung hat.
3. Tipp auf **JSONL**, **Text**, **Markdown** oder **Story**.

Der Browser lädt die Datei herunter. Sie enthält die Verzweigung, die du gerade ansiehst, samt ihrer Nachrichten.

<a id="export-part-of-a-chat"></a>

## Einen Teil eines Chats exportieren

Mit **Export a range** (Bereich exportieren) speicherst du nur einige Nachrichten. In Game-Chats gibt es diese Funktion nicht.

1. Klick in **Chat branches** auf **Export a range**.
2. Klick zuerst die erste und dann die letzte Nachricht an. Ein Hinweis lautet „Select the first and last message to export.“
3. Klick auf **Export selected** (Auswahl exportieren).
4. Prüf im Dialog **Export messages** (Nachrichten exportieren) die Anzahl der Nachrichten sowie die erste und die letzte Nachricht und wähle dann **Text**, **Markdown**, **JSONL** oder **Story**.

Marinara exportiert alle Nachrichten von der ersten bis zur letzten, die du ausgewählt hast. Mit **Cancel** (Abbrechen) beendest du den Vorgang, ohne zu exportieren.

<a id="export-several-chats-at-once"></a>

## Mehrere Chats auf einmal exportieren

Du kannst Chats im Fenster **Import / Export** auswählen oder sie in der Liste markieren.

Im Fenster **Import / Export**:

1. Klick in **Chats** auf den Tab für den gewünschten Modus: **CONVO**, **RP** oder **GM**. Das Fenster listet nur die Chats dieses Tabs auf.
2. Klick oben im Panel auf **Import / Export**. Das Fenster **Import / Export chats** öffnet sich.
3. Klick auf **Exportieren**.
4. Markiere die gewünschten Chats. **Alle auswählen** markiert jeden angezeigten Chat, und **Alle hinzufügen** an einem Ordner fügt die Chats darin und in seinen Unterordnern hinzu. Grenze die Liste mit der Suche ein.
5. Klick auf **Exportieren (N)**.

In der Liste:

1. Klick auf **Weitere Aktionen** (die Schaltfläche **⋯** neben dem Sortiermenü), dann auf **Chats auswählen**.
2. Klick jeden gewünschten Chat an. Eine Leiste unten zeigt die Anzahl, zum Beispiel „3 ausgewählt“.
3. Klick in der Leiste auf **Exportieren**.

In beiden Fällen lädt dein Browser eine `.zip`-Datei mit einer **JSONL**-Datei pro Chat herunter. Der Sammelexport verwendet immer **JSONL**. Über die Auswahlleiste kannst du Chats auch löschen, verschieben und ihnen ein Profil zuweisen: siehe [Mehrere Chats auswählen](managing-chats.md#selecting-multiple-chats).

<a id="import-a-chat-as-a-new-chat"></a>

## Einen Chat als neuen Chat importieren

Damit erstellst du neue Chats aus `.jsonl`-Dateien, die Marinara gespeichert oder SillyTavern exportiert hat, oder aus einer `.zip` mit solchen Dateien, etwa einem Sammelexport.

1. Klick in **Chats** oben im Panel auf **Import / Export**. Das Fenster **Import / Export chats** öffnet sich.
2. Klick auf **Importieren**.
3. Zieh eine oder mehrere Dateien auf das Fenster oder klick darauf, um Dateien auszuwählen. Jede Datei kann ein `.jsonl`-Chat oder eine `.zip` mit `.jsonl`-Chats sein.

Das Fenster schließt sich von selbst, und eine Meldung sagt, was importiert wurde. Marinara wechselt dann zum Modus-Tab des importierten Chats und öffnet ihn. Bei mehreren Dateien öffnet es den letzten Chat. Das Fenster bleibt mit einer Liste offen, wenn eine Datei fehlgeschlagen ist oder du einen Chat prüfen solltest, zum Beispiel weil seine Persona nicht in deiner Bibliothek ist.

Ein Marinara-Export behält seinen Modus. Eine SillyTavern-Datei wird zu einem Roleplay-Chat. Nennt die Datei eines Chats einen Charakter, wird der Chat mit dem Charakter dieses Namens in deiner Bibliothek verknüpft. Mehr zu SillyTavern-Dateien findest du unter [Aus SillyTavern importieren](../data/importing-from-sillytavern.md).

Wenn es nicht funktioniert hat: Das Fenster zeigt den Grund neben der Datei. Bei einer `.zip` ohne `.jsonl`-Datei darin steht „No importable files were found inside that ZIP archive.“.

<a id="import-a-chat-as-a-new-branch"></a>

## Einen Chat als neue Verzweigung importieren

So lädst du eine `.jsonl`-Datei als neue Verzweigung in einen Chat, den du schon hast. Siehe [Chat-Verzweigungen](branches.md).

1. Öffne den Chat, dem du die Verzweigung hinzufügen möchtest.
2. Öffne **Chat settings**, klapp **Chat branches** auf und klick auf **Import**.
3. Wähle eine einzelne `.jsonl`-Datei, die aus SillyTavern oder Marinara exportiert wurde.

Du siehst „N Nachrichten als neue Verzweigung importiert“, und Marinara wechselt zur neuen Verzweigung. Sie gehört zur Verzweigungsgruppe des Chats und übernimmt Charaktere, Persona, Verbindung und Prompt-Preset des geöffneten Chats.

Wenn es nicht funktioniert hat: Eine Meldung zeigt **Import fehlgeschlagen** mit dem Grund.

## Reasoning und private Notizen in Exporte übernehmen

Zwei Einstellungen entscheiden, ob versteckter Text in Export-Dateien landet. Beide sind Schalter unter **Settings → Advanced → Message tools**, und beide sind standardmäßig aus. Sie gelten für Exporte einzelner Chats und für `.zip`-Exporte.

| Einstellung | Wenn an |
| --- | --- |
| **Include reasoning in exports** | Nimmt die gespeicherten Denkschritte des Modells in jedes Format auf. In **Markdown**- und **Story**-Dateien stehen sie in einem aufklappbaren Abschnitt **Thinking** (Nachdenken) unter der Nachricht. |
| **Include private notes in exports** | Nimmt deine privaten Notizen zu Nachrichten in **JSONL**- und **Text**-Exporte auf. |

> **Warnung:** Lass beide aus, bevor du ein Transkript weitergibst. Verstecktes Reasoning und private Notizen können Dinge enthalten, die du gar nicht mitschicken wolltest.

## Weiterführende Anleitungen

- [Chat-Verzweigungen](branches.md): der Abschnitt **Chat-Verzweigungen** und seine Export-Schaltflächen.
- [Deine Chat-Liste verwalten](managing-chats.md): viele Chats auswählen, verschieben und löschen.
- [Aus SillyTavern importieren](../data/importing-from-sillytavern.md): Chats, Charaktere und mehr aus SillyTavern übernehmen.
- [Marinara sichern und wiederherstellen](../data/backup-and-restore.md): alle deine Daten auf einmal sichern.
