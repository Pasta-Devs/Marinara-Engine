# Verbindungen organisieren

In dieser Anleitung erfährst du, wie du Konten und Modelle im Panel **Connections** (Verbindungen) aufgeräumt hältst: Einklappen, mit Stern markieren, Verschieben, Entfernen, Ordner, Shuffle und Export. Wie du ein Konto hinzufügst, steht unter [Verbindung zu einem KI-Anbieter herstellen](connecting-to-a-provider.md).

Am Computer kann das Panel **Connections** in einem eigenen Fenster schweben. Es öffnet sich breit genug, um die Einstellungen eines Modells, ein Gerät oder eine andere Modellliste neben der Kontoliste zu zeigen. Siehe [Ein Panel neben deiner Arbeit schweben lassen](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Die Kontoliste

Der Tab **Konten** des Panels listet deine Konten. Jedes Konto zeigt sein Bild, seinen Namen, die Zahl seiner Modelle und seine Adresse. Braucht ein Konto deine Aufmerksamkeit, zeigt eine Beschriftung neben seinem Namen den Grund: **Aus**, **Schlüssel erforderlich**, **Wenig Guthaben** (weniger als 1 in der Währung des Kontos übrig) oder **Kein Guthaben mehr**. Kann Marinara das Guthaben oder die Tarifnutzung eines Kontos auslesen, zeigt es beides in **Konto bearbeiten** unter **Nutzung und Guthaben**. Eine Modellzeile zeigt das Bild des Modells, seinen Namen und Badges, etwa die Aufgabe, die es übernimmt (**Main**, **Agenten**, **Bilder**), **Eigene Einstellungen**, seinen Preis oder **Abo** für Modelle, die in einem Abo enthalten sind. Die Modelle, die Marinara auf diesem Gerät ausführt, findest du im Tab **Eingebaut**. Siehe [Eingebautes Modell einrichten](local-model.md).

Ein Klick auf die Zeile eines Kontos klappt seine Modelle ein, ein weiterer Klick zeigt sie wieder. Marinara merkt sich, welche Konten du eingeklappt hast.

Oben im Tab **Konten** öffnet **Hinzufügen** den Dialog **Konto hinzufügen**, und **Import / Export** öffnet **Import / Export Connections** (siehe [Exportieren und importieren](#export-and-import)). Das Suchfeld **N Modelle durchsuchen** filtert die Liste beim Tippen. Daneben sortiert **Sort accounts** die Konten: **Manuelle Reihenfolge** (zum Umsortieren ziehen), **A–Z**, **Z–A**, **Neueste** oder **Älteste**. **Neuer Ordner** fügt einen Ordner hinzu (siehe [Ordner](#folders)).

**Weitere Aktionen** (drei Punkte) neben dem Suchfeld enthält diese Einträge:

| Eintrag | Funktion |
| --- | --- |
| **Modelle auswählen** | Lässt dich mehrere Modelle auf einmal verschieben, exportieren oder löschen. |
| **Alle Konten exportieren** | Siehe [Exportieren und importieren](#export-and-import). |
| **Alle Konten einklappen**, **Alle Konten ausklappen** | Klappt alle Konten ein oder auf. |
| **Nach Konto gruppieren**, **Nach Ordner gruppieren** | Wechselt, wie die Modelle gruppiert werden. Siehe [Ordner](#folders). |
| **Nur Aus oder Key erforderlich anzeigen** | Listet nur Konten, die Aufmerksamkeit brauchen. Der Eintrag erscheint, wenn ein Konto Aufmerksamkeit braucht. |
| **Kosten-Badges anzeigen**, **Preise, Tarifabzeichen und Guthaben** | Zeigt den Preis jedes Modells sowie die Tarifabzeichen und Guthaben, die Marinara von deinen Diensten abruft. |

Manche Konten erreichen Modelle mehrerer Hersteller, etwa NanoGPT oder ein Proxy. Ihre Modelle sind unter Überschriften wie **via NanoGPT** gruppiert.

### Kontoaktionen

Klick in der Zeile eines Kontos auf **⋯**:

| Aktion | Funktion |
| --- | --- |
| **Edit account** | Öffnet seine Einstellungen, darunter **Name**, **Address**, **API key** und **Use this account**. |
| **Replace key** | Fügt einen neuen Key ein. Steht der alte Key auch bei anderen Konten, fragt Marinara, ob es diese ebenfalls aktualisieren soll. |
| **Test** | Prüft den Key und zeigt das Ergebnis. |
| **Add model** | Öffnet die Modellliste des Kontos. |
| **Select models** | Lässt dich mehrere Modelle auf einmal verschieben oder löschen. |
| **Duplicate** | Legt eine Kopie des Kontos mit Kopien seiner Modelle an. |
| **Turn off** / **Turn on** | Schaltet die Nutzung des Kontos durch Marinara aus oder wieder ein. |
| **Delete account** | Siehe unten. |

Um ein Konto zu löschen, klick auf **Delete account** (Konto löschen). Marinara bittet dich um Bestätigung und listet unter **Used by** (genutzt von) auf, was seine Modelle nutzt: Chats, Agenten, Modelle und Aufgaben. Klick auf **Delete with its N models** (mit seinen N Modellen löschen), um das Konto samt seinen Modellen zu entfernen. Diese Chats und Aufgaben brauchen danach ein anderes Modell. Lässt sich ein Modell nicht entfernen, listet der Editor es unter **This account still has models. Remove these first:** auf. Öffne jedes davon und entferne es.

In **Edit account** prüft **Test account** (Konto testen) den Key, **Usage and balance** zeigt die Nutzung deines Tarifs, und **More options** (Weitere Optionen) enthält **Requests per minute** (Anfragen pro Minute) und **Parallel requests** (parallele Anfragen).

### Anbietersymbole

Jedes Konto zeigt das Symbol seines Dienstes. Die Symbole werden mit Marinara ausgeliefert und nie aus dem Internet geladen. Ein Konto mit eigener Adresse zeigt das Symbol eines bekannten Servers oder Gateways, wenn seine Adresse oder sein Name einen solchen enthält, etwa Ollama, LM Studio, KoboldCpp, Bifrost oder LiteLLM. Andernfalls zeigt es den ersten Buchstaben seines Namens. Um ein eigenes zu wählen, klick auf das Bild eines Kontos und wähl dann ein Dienst-Logo, lade ein Bild hoch oder nutze Buchstaben.

<a id="starred-models"></a>

## Mit Stern markierte Modelle

Ein Stern markiert die Modelle, die du schnell finden willst. Mit Stern markierte Modelle stehen unter **Starred** (mit Stern markiert) weit oben in jeder Modellauswahl: in den Fenstern **Model for** (Modell für) im Tab **Aufgaben**, in **Model for this chat** (Modell für diesen Chat) und in den Modellfeldern der **Chat Settings** (Chat-Einstellungen) und des Agenten-Editors.

Um ein Modell mit einem Stern zu markieren, klick in der Liste **Add model** (Modell hinzufügen) des Kontos auf seinen Stern oder wähl **Star** (mit Stern markieren) im Menü **⋯** des Modells. Auch wenn du einem Modell eine Aufgabe gibst, wird es gespeichert.

Um den Stern zu entfernen, klick erneut darauf. Marinara entfernt das Modell und zeigt einige Sekunden lang **Rückgängig**. Ohne Stern bleibt das Modell erhalten, wenn ein Chat es nutzt, es im Bereich **Aufgaben** eine Rolle hat, eigene Einstellungen besitzt oder das letzte Modell seines Kontos ist. Die Meldung nennt den Grund.

Um die Reihenfolge zu ändern, klick in einer Modellauswahl neben **Mit Stern markiert** auf **Reihenfolge bearbeiten** und zieh ein Modell an seinem Griff. Du kannst Modelle aus verschiedenen Konten beliebig mischen. Mit der Tastatur setzt du den Fokus auf einen Griff und drückst **Alt + Up** oder **Alt + Down**. Klick zum Schluss auf **Fertig**. Während du die Reihenfolge bearbeitest, wählt ein Klick das Modell nicht aus. Marinara speichert die Reihenfolge mit deinen übrigen Einstellungen, sodass sie auf allen Geräten gleich ist. Auch die **Mit Stern markiert**-Liste eines einzelnen Kontos übernimmt sie. Modelle, die du später markierst, kommen ans Ende.

## Modellaktionen

Klick in einer Modellzeile auf **⋯**:

| Aktion | Funktion |
| --- | --- |
| **Use for…** (Verwenden für…) | Öffnet die Aufgabenliste. Klick auf eine Aufgabe, um sie dem Modell zu geben, wie im Tab **Aufgaben**. Ein Häkchen markiert die Aufgaben, die es bereits übernimmt. |
| **Edit model** | Öffnet seine Einstellungen. Ein Klick auf die Modellzeile bewirkt dasselbe. |
| **Move to account…** | Verschiebt das Modell in ein anderes Konto. Danach nutzt es den Key dieses Kontos. |
| **Folder** | Legt das Modell in einen Ordner. |
| **Duplicate** | Legt eine vollständige Kopie mit denselben Einstellungen an. |
| **Add to Shuffle** / **Remove from Shuffle** | Siehe [Shuffle](#shuffle). |
| **Change picture** | Öffnet die Bildauswahl. |
| **Remove** | Löscht das Modell nach einer Bestätigung. Die Bestätigung listet auf, was es nutzt. |

Verschiebst du ein Modell, ziehen sein Name, sein Bild, seine Aufgaben und seine Chats mit, und die Dienstoptionen werden zurückgesetzt.

Am Computer kannst du eine Modellzeile auf einen Chat ziehen, um das Modell in diesem Chat zu verwenden.

### Das Einstellungsfenster eines Modells (Computer)

Am Computer öffnen sich die Einstellungen eines Modells in einem schwebenden Fenster statt über einem abgedunkelten Bildschirm. Der Rest von Marinara bleibt währenddessen bedienbar.

- Zieh das Fenster an seiner Kopfzeile und ändere seine Größe an den Kanten. Lass es am linken oder rechten Bildschirmrand los, um es dort anzudocken, oder am oberen Rand, um den Bildschirm zu füllen. Es öffnet sich für jedes Modell dort, wo du es gelassen hast.
- Öffnest du ein Modell aus einem schwebenden Fenster **Verbindungen**, wandert dieses Fenster in die Seitenleiste, solange die Einstellungen offen sind. Die Modellliste bleibt in der Seitenleiste sichtbar, damit du zwischen Modellen wechseln kannst.
- Klick auf ein anderes Modell in der Liste, um stattdessen dessen Einstellungen zu sehen. Bei ungespeicherten Änderungen fragt Marinara zuerst nach: **Keep editing**, **Discard** oder **Save & close**.
- Ist das Fenster breit, stehen die Einstellungen in zwei Spalten, damit du weniger scrollen musst.
- **Escape** oder das **×** schließt es. Ist das Fenster **Verbindungen** in die Seitenleiste gewandert, kehrt es an seine vorherige Position als schwebendes Fenster zurück, und die Seitenleiste zeigt wieder, was sie vorher gezeigt hat. Auf dem Handy öffnen sich die Einstellungen eines Modells weiterhin als Panel.

<a id="folders"></a>

## Ordner

Ordner gruppieren deine Konten und Modelle, zum Beispiel **RP** und **Work**. Damit sie erscheinen, wähl unter **More actions** die Option **Group by folder** (nach Ordner gruppieren).

Um ein ganzes Konto abzulegen, zieh seine Karte auf einen Ordner oder klick am Konto auf **⋯** und wähl **Ordner**. Seine Modelle ziehen mit, und Modelle, die du später hinzufügst, landen im selben Ordner. Auch ein Konto ohne Modelle kann in einen Ordner.

Ein Modell kann auch in einem eigenen Ordner liegen, getrennt von seinem Konto. Dieser Ordner zeigt dann eine zweite Karte des Kontos mit nur diesem Modell, und die Modellauswahl des Chats listet es dort ebenfalls auf. Verschiebst du das Konto später, bleibt das Modell in seinem eigenen Ordner. Um es zurück auf die Hauptkarte zu holen, wähl den Ordner des Kontos für das Modell oder zieh seine Karte auf diesen Ordner.

1. Klick an einem Modell auf **⋯** und wähl **Folder** (Ordner).
2. Wähl einen Ordner, oder klick auf **New folder…** (neuer Ordner), tipp einen Namen ein und klick auf **Create** (Erstellen).

Ein Ordner kann ein Symbol und eine Farbe haben. Um einen Ordner umzubenennen oder zu löschen, öffne sein Menü **⋯**. Im selben Menü stehen **New subfolder** (Neuer Unterordner) und **Move folder** (Ordner verschieben): Ordner können weitere Ordner enthalten, siehe [Ordner in Ordnern](../characters/library-organization.md#folders-inside-folders). Löschst du einen Ordner, bleiben seine Konten und Modelle erhalten und landen im Ordner darüber oder unter **Not in a folder**.

## Shuffle

Mit Shuffle wählt ein Chat jedes Mal ein anderes Modell, wenn er eine Antwort schreibt. Nutze es, um Anfragen über mehrere Dienste oder Modelle zu verteilen.

1. Klick an jedem Modell, das in den Pool soll, auf **⋯** und wähl **Add to Shuffle** (zu Shuffle hinzufügen).
2. Öffne in einem Chat **Model for this chat** im Eingabebereich des Chats oder **Chat Settings → Connection → Model** (Chat-Einstellungen → Verbindung → Modell) und wähl **Shuffle** (Zufallsauswahl).

Jede Antwort greift dann auf ein zufälliges Modell aus deinem Shuffle-Pool zurück.

<a id="pick-some-models-more-often"></a>

### Manche Modelle öfter wählen lassen

Jedes Modell im Pool hat dieselbe Chance, solange du den Modellen keine Gewichte gibst. Gewichte lohnen sich, wenn ein Modell die meisten Antworten schreiben soll und die anderen für Abwechslung sorgen sollen.

1. Öffne **Settings → Advanced → Features** (Einstellungen → Erweitert → Funktionen) und schalte **Weighted Shuffle** (gewichtete Zufallsauswahl) ein.
2. Öffne in einem Chat **Model for this chat** und wähl **Shuffle**.
3. Gib in das Feld neben jedem Modell im Pool ein Gewicht ein und drück dann <kbd>Enter</kbd> oder klick außerhalb des Felds.

Die Chance eines Modells ist sein Gewicht geteilt durch die Summe aller Gewichte. Bei den Gewichten 1, 4 und 2 schreiben die drei Modelle im Schnitt 1, 4 und 2 von je 7 Antworten. Der Prozentwert neben jedem Feld zeigt diesen Anteil. Ein Modell, das auf eine Prüfung wartet oder dessen Konto aus ist oder einen Key braucht, zeigt statt eines Prozentwerts **Skipped**, weil Shuffle es nicht wählt. Zeig auf **Skipped**, um den Grund zu sehen.

Ein neues Modell startet mit dem Gewicht 1. Ein Gewicht kann jede Zahl von 0,001 bis 1.000 sein. Eine Zahl außerhalb dieses Bereichs wird auf die nächste Grenze gesetzt, aus 0 wird also 0,001. Ein Anteil unter 0,1 % erscheint als `<0.1%`. Um ein Modell aus dem Pool zu nehmen, entferne sein Häkchen. Schaltest du **Weighted Shuffle** aus, bleiben die Gewichte erhalten, werden aber nicht verwendet, und alle Modelle haben wieder dieselbe Chance.

Scheitert das Modell, das für eine Antwort gezogen wurde, und hat **Main** ein Modell unter **If it fails** (falls es fehlschlägt), schreibt stattdessen dieses Modell die Antwort. Ein Hinweis nennt das gescheiterte Modell und einen kurzen Grund wie „key rejected“, „rate limited“ oder „not found“, dazu den Fehlercode, wenn der Dienst einen mitgeschickt hat. Die Antwort behält eine kleine Markierung **Fallback**. Tipp darauf oder zeig darauf, um dieselbe Zeile erneut zu sehen.

Eine Auswahl in **Model for this chat** ändert nur diesen Chat. Um das Modell für neue Chats zu ändern, leg **Main** im Tab **Aufgaben** fest.

<a id="export-and-import"></a>

## Exportieren und importieren

Konten lassen sich in eine Datei exportieren – als Backup oder für den Umzug auf eine andere Installation. Später importierst du sie wieder.

> **Warnung:** Exporte enthalten nie API-Keys. Öffne nach dem Import jedes Konto und trag seinen Key erneut ein. Gib einen Key niemals an andere weiter.

- **Ein Modell exportieren:** Öffne es mit **Edit model** (Modell bearbeiten) und klick auf **Export model** (Modell exportieren).
- **Einige oder alle exportieren:** Klick auf **Import / Export**, dann auf **Exportieren**. Markiere die gewünschten Modelle und klick auf **Export (N)**. Um alle Konten auf einmal zu exportieren, öffne **Weitere Aktionen** und wähl **Alle Konten exportieren**. Marinara erinnert dich daran, dass die Datei keine Keys enthält. Klick auf **Exportieren**.
- **Ausgewählte Modelle exportieren:** Wähl **Modelle auswählen** unter **Weitere Aktionen**, markiere die Modelle und klick dann in der Leiste unten auf **Exportieren**.
- **Importieren:** Klick auf **Import / Export**, dann auf **Importieren**. Zieh eine oder mehrere Dateien (`.json`, `.jsonl` oder `.zip`) in das Fenster, oder klick, um sie auszuwählen. Das gilt auch für die exportierte `marinara-connections.zip`. Jedes importierte Konto hat einen leeren Key, bis du ihn ausfüllst.

Ein einzelnes Modell wird als `.connection.json`-Datei heruntergeladen. Mehrere kommen gemeinsam als `marinara-connections.zip`. Sterne sind enthalten. Der Modellkatalog des Dienstes ist es nicht; er wird neu geladen, wenn du die Modelle des Kontos zum ersten Mal öffnest.

## Verwandte Anleitungen

- [Verbindung zu einem KI-Anbieter herstellen](connecting-to-a-provider.md)
- [Chat Settings im Überblick](../chats/chat-settings.md)
