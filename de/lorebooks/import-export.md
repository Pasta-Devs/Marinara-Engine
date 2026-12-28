# Lorebooks importieren und exportieren

Importiere Lorebooks, um Fakten über deine Welt aus Dateien zu übernehmen, und exportiere sie, um sie weiterzugeben oder zu sichern. Diese Anleitung behandelt einzelne Dateien, viele Dateien auf einmal und die vier Exportformate. Ein Lorebook ist eine Sammlung von Notizen mit Schlüsselwörtern, die Marinara in den Prompt einfügt, sobald ein passendes Wort fällt. Andere Tools nennen diese Funktion World Info.

## Was sich importieren lässt

Marinara erkennt den Dateityp selbst, und du brauchst weder ein Konto noch einen API-Key.

| Datei | Inhalt |
| --- | --- |
| `.json` | Ein aus Marinara exportiertes Lorebook, das alle Felder und Ordner bewahrt, oder eine World-Info-Datei aus einem anderen Tool, etwa World Info aus SillyTavern oder das „character-book“-Format der V2-Charakterkarten. Marinara ordnet die Felder den eigenen zu. |
| `.md` oder `.csv` | Eine Markdown- oder CSV-Datei im Exportformat von Marinara. Jede Datei wird zu einem neuen Lorebook, das nach der Datei benannt ist. Zum Format siehe [Einträge aus Markdown oder CSV importieren](#import-entries-from-markdown-or-csv). |
| `.zip` | Mehrere der oben genannten Dateien in einem ZIP, etwa aus einem Massenexport. Marinara entpackt es und importiert jede Datei. |

## Ein Lorebook importieren

1. Öffne das Panel **Lorebooks**.
2. Klick in der oberen Leiste auf das Symbol mit dem Download-Pfeil, das mittlere von drei Symbolen. Sein Tooltip lautet **Import** (Importieren). Das Plus-Symbol ist **New** (Neu), das Häkchen-Symbol **Select** (Auswählen).
3. Tippe oder klick im Fenster **Lorebook importieren** auf das Feld mit dem Text **Lege eine oder mehrere Lorebook-Dateien hier ab oder klick zum Durchsuchen** und wähle deine Dateien aus. Am Computer kannst du Dateien auch auf das Feld ziehen. Du kannst mehrere auf einmal wählen und die Dateitypen mischen.
4. Warte, bis sich das Fenster von selbst schließt. Eine Meldung nennt das Lorebook oder sagt, wie viele importiert wurden. Die neuen Lorebooks findest du im Panel **Lorebooks**.
5. Bleibt das Fenster offen, lies den Hinweis neben jeder Datei und klick dann auf **Close** (Schließen). Das passiert, wenn eine Datei fehlgeschlagen ist (eine rote Markierung mit einem Fehler) oder wenn Marinara Einträge an eine andere Stelle im Prompt verschoben hat, etwa solche, die SillyTavern neben die Autorennotiz setzt.

Als Erstellungsdatum übernimmt Marinara das Datum aus der Datei.

Wenn es nicht funktioniert hat: Lies den Fehler neben der Datei. Eine Datei, die kein Lorebook oder beschädigt ist, schlägt für sich allein fehl, während die anderen Dateien importiert werden.

<a id="download-a-lorebook-from-chub"></a>

## Ein Lorebook von Chub herunterladen

Lorebooks auf [Chub](https://chub.ai/lorebooks) kannst du importieren, ohne vorher eine Datei zu speichern. Wenn die Handy-App Marinara auf dem Handy selbst ausführt, ist **Download** ausgegraut, und du importierst stattdessen eine Lorebook-Datei.

1. Öffne das Panel **Lorebooks**.
2. Klick oben auf **Download** (Herunterladen). Der Card Browser öffnet sich mit dem Titel **Browse lorebooks online** (Lorebooks online durchsuchen).
3. Suche, sortiere oder filtere nach Tags und klick dann auf ein Lorebook. Seine Seite zeigt die Beschreibung und die ersten 30 Einträge. Klick auf einen Eintrag, um ihn zu lesen.
4. Wähl unter **Imported tags** (importierte Tags) **All tags** (alle Tags), **No tags** (keine Tags) oder **Existing only** (nur vorhandene Tags, die deine Lorebooks bereits verwenden).
5. Klick auf **Import** (Importieren). Das Lorebook, alle seine Einträge, sein Bild und die gewählten Tags erscheinen im Panel **Lorebooks**.

Chub kann Lorebooks für Erwachsene nicht herausfiltern, daher werden sie immer angezeigt. Erwähnen die Tags eines Lorebooks NSFW, erscheint ein **NSFW**-Kennzeichen. Sein Bild bleibt unscharf, solange das Kontrollkästchen **NSFW** ausgeschaltet ist. Hak es an, um diese Bilder zu sehen. Lorebooks ohne einen solchen Tag werden unabhängig vom Inhalt scharf angezeigt.

## Nach dem Import

Ein importiertes Lorebook funktioniert sofort mit Schlüsselwörtern. Nutzt du die semantische Suche, bau seine Vektoren neu auf. Siehe [Semantische Suche für Lorebooks](semantic-search.md).

## Ein Lorebook exportieren

1. Klick im Panel **Lorebooks** auf ein Lorebook, um es zu öffnen.
2. Klick in der Kopfzeile des Editors auf **…** (**Weitere Aktionen**) und dann auf **Lorebook exportieren**.
3. Wähle im Fenster **Export Lorebook** ein Format. Dein Browser lädt die Datei herunter.

| Format | Was du bekommst | Wofür |
| --- | --- | --- |
| **Marinara Native** | Jedes Feld der Einträge und jeden Ordner. Die Datei endet auf `.marinara.json`. | Ein Lorebook in eine andere Marinara-Installation bringen. |
| **Compatible JSON** | Eine ordnerlose World-Info-Datei, die auf `.json` endet. Einige Marinara-eigene Details gehen verloren. | Andere Roleplay-Tools. |
| **Markdown** | Eine Überschrift `## Name` pro Eintrag mit einer Zeile `Keys:`. | Lesen und Bearbeiten in einem Texteditor. |
| **CSV** | Eine Tabelle mit den Spalten name, keys, content, folder, enabled, constant und probability. | Viele Einträge in einer Tabellenkalkulation bearbeiten. |

## Viele Lorebooks auf einmal exportieren

1. Klick im Panel **Lorebooks** auf das Häkchen-Symbol (**Select**).
2. Hak jedes Lorebook an, das du exportieren willst.
3. Klick in der Leiste unten auf **Exportieren**. Das Fenster **Lorebook exportieren** öffnet sich.
4. Wähle ein Format. Dein Browser lädt ein ZIP mit einer Datei pro Lorebook in diesem Format herunter, etwa `marinara-lorebooks.zip`.

Ist nur ein Lorebook ausgewählt, erhältst du dessen Datei ohne ZIP. Um ein ZIP wieder einzulesen, importiere es im Fenster **Lorebook importieren**. Nimm **Marinara Native**, damit alle Felder und Ordner zurückkommen.

<a id="import-entries-from-markdown-or-csv"></a>

## Einträge aus Markdown oder CSV importieren

Du kannst einem Lorebook Einträge aus einer Markdown- oder CSV-Textdatei hinzufügen, etwa aus einer Datei, die du nach dem Export bearbeitet hast.

1. Öffne das Lorebook, klick in der Kopfzeile des Editors auf **…** (**Weitere Aktionen**) und dann auf **Einträge aus Markdown oder CSV importieren**.
2. Klick im Fenster **Import entries** (Einträge importieren) auf **Choose file** (Datei auswählen) oder füge Text in das Feld ein.
3. Prüf **Format**. Marinara errät es aus dem Text.
4. Lies die Vorschau. Für Markdown nimmst du pro Eintrag eine Überschrift `## Name`, optional eine Zeile `Keys: a, b` und dann den Text. Für CSV nimmst du eine Kopfzeile mit name, keys und content sowie optional den Spalten folder, enabled, constant und probability. Die Vorschau zeigt, wie viele Einträge bereit sind, und listet Fehler und Warnungen nach Zeile auf.
5. Wähle unter **Import into** (importieren in) **This lorebook** (dieses Lorebook) oder **New lorebook** (neues Lorebook). Für ein neues Lorebook gib unter **New lorebook name** einen Namen ein.
6. Wähle unter **When an entry name already exists** (wenn ein Eintragsname schon existiert) **Skip the imported entry** (importierten Eintrag überspringen), **Import as a renamed copy** (als umbenannte Kopie importieren) oder **Overwrite the existing entry** (vorhandenen Eintrag überschreiben).
7. Klick auf die Schaltfläche **Import**, die die Zahl der Einträge zeigt.

Eine Toast-Meldung sagt dir, wie viele Einträge hinzugefügt, überschrieben und übersprungen wurden.

Wenn es nicht funktioniert hat: Die Schaltfläche bleibt gesperrt, wenn die Datei einen Fehler hat, der die ganze Datei betrifft, etwa fehlende Pflichtspalten, oder wenn kein Eintrag gültig ist. Korrigiere die Zeilen, die die Vorschau auflistet.

## Einen kompletten SillyTavern-Ordner importieren

Wie du aus einem vollständigen SillyTavern-Ordner importierst, mit Charakteren, Chats und Presets, steht unter [Aus SillyTavern importieren](../data/importing-from-sillytavern.md).

## Verwandte Anleitungen

- [Lorebooks – Überblick](overview.md)
- [Lorebooks mit Charakteren und Personas verknüpfen](linking-to-characters.md)
- [Semantische Suche für Lorebooks](semantic-search.md)
- [Aus SillyTavern importieren](../data/importing-from-sillytavern.md)
