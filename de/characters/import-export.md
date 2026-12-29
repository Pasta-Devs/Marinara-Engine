# Charakterkarten importieren und exportieren

Eine Charakterkarte ist eine Datei mit genau einem Charakter darin: Name, Beschreibung, Persönlichkeit, Begrüßungen und oft ein Avatar-Bild. Importiere Karten, um Charaktere aus anderen Apps und von anderen Seiten hinzuzufügen. Exportiere deine eigenen Charaktere, um sie zu sichern oder weiterzugeben.

<a id="importing-a-character"></a>

## Einen Charakter importieren

Bevor du anfängst: Du brauchst eine Charakterkarten-Datei auf deinem Gerät. Willst du stattdessen online nach Karten suchen, siehe [Card browser](bot-browser.md).

1. Klick in der oberen Navigationsleiste auf **Characters** (Charaktere). Siehst du den Eintrag nicht, öffne zuerst **More** (Mehr).
2. Klick in der Werkzeugleiste auf **Import / Export** (Importieren / Exportieren) und dann auf **Import** (Importieren). Das Fenster **Import character** (Charakter importieren) öffnet sich.
3. Stell die Importoptionen unten ein. Sie gelten für jede Datei dieses Durchgangs.
4. Leg deine Dateien auf dem Fenster ab oder tipp bzw. klick darauf, um die Dateiauswahl deines Geräts zu öffnen. Du kannst mehrere Dateien auswählen, auch gemischte Typen.
5. Warte, bis sich das Fenster von selbst schließt. Eine Meldung sagt `Imported "Name"` oder nennt die Zahl der importierten Charaktere.
6. Du findest den neuen Charakter unter **Characters**.

Das Fenster bleibt mit einer Ergebnisliste offen, wenn etwas deine Aufmerksamkeit braucht: Eine Datei ist fehlgeschlagen (eine rote Markierung mit einer Fehlermeldung), du hast eine Karte übersprungen, ein eingebautes Lorebook konnte nicht angelegt werden oder **Split description into fields** hat Text verschoben.

Marinara nimmt diese Dateitypen an:

| Dateityp | Was es ist |
| --- | --- |
| **.json** | Eine als Text gespeicherte Karte. Marinara-Exporte (`.marinara.json`) sind ebenfalls .json-Dateien. |
| **.png** | Ein Kartenbild, dessen Kartendaten im Bild versteckt liegen. |
| **.charx** | Ein Kartenpaket, gespeichert als ZIP-Datei. |
| **.marinara** | Eine Marinara-Exportdatei. |
| **.zip** | Mehrere Kartendateien in einem ZIP, etwa aus einem Massenexport. Marinara entpackt es und importiert jede Karte. |

Ein Marinara-Export behält die meisten Details. Die anderen Typen stammen aus SillyTavern, Chub, Risu und ähnlichen Werkzeugen.

Wenn es nicht funktioniert hat: Lies die rote Meldung neben der Datei. Die übrigen Dateien des Durchgangs werden trotzdem importiert.

<a id="import-options"></a>
### Importoptionen

| Option | Möglichkeiten |
| --- | --- |
| **Imported card tags** (Tags der importierten Karte) | **All tags** (Standard): jedes Tag behalten. |
| | **No tags**: die Tags überspringen. |
| | **Existing only**: nur Tags behalten, die es in deiner Bibliothek schon gibt. |
| **Imported regex scripts** (importierte Regex-Skripte) | **Character only** (Standard): Die Regeln laufen für diesen Charakter. |
| | **Global**: Die Regeln landen unter **Presets → Regexes** und können chatübergreifend laufen. |
| **Split description into fields** (Beschreibung in Felder aufteilen) | Standardmäßig aus. Hake es an, um gekennzeichneten Text zu Persönlichkeit, Aussehen und Ähnlichem aus **Description** (Beschreibung) in eigene Felder zu verschieben. |

Regex-Skripte sind kleine Regeln, die Text ersetzen. Bleib bei **Character only**, solange du die Regeln nicht überall haben willst. Karten für Erzähler, Welten oder mehrere Charaktere bleiben beim Aufteilen unverändert.

<a id="cards-with-a-built-in-lorebook"></a>
### Karten mit eingebautem Lorebook

Ein Lorebook ist eine Sammlung von Hintergrundwissen, das die KI während eines Chats nachschlägt. Hat eine Karte ein eingebautes Lorebook, hält der Import an und zeigt **Embedded lorebook found** (eingebettetes Lorebook gefunden). Dort steht jede Datei mit der Anzahl ihrer Einträge. Wähle eine Option für den gesamten Durchgang:

- **Lorebook importieren** legt zusätzlich ein eigenständiges Marinara-Lorebook an, das mit dem Charakter verknüpft ist.
- **Skip lorebook** belässt das Lorebook nur innerhalb der Karte.

### Einen kompletten SillyTavern-Ordner importieren

Um eine komplette SillyTavern-Installation zu übernehmen, nimm den Massenimport unter **Einstellungen → Daten**. Er bringt Charaktere, Chats, Presets und Lorebooks gemeinsam mit. Siehe [Aus SillyTavern importieren](../data/importing-from-sillytavern.md).

<a id="update-a-character-you-already-have"></a>
## Einen vorhandenen Charakter aktualisieren

Wenn der Autor einer Karte eine neuere Version veröffentlicht, kannst du deine Kopie aktualisieren, statt eine zweite hinzuzufügen. Der Charakter behält sein Feld **Title / comment** (Titel / Kommentar), seine Chats, Erinnerungen, Galerie, Sprites, seinen Ordner, Favoritenstern, seine Farben und deine eigenen Tags. Seine aktuelle Karte wird zuerst im **Versionsverlauf** gespeichert (auch bei ausgeschalteter automatischer Versionierung), damit du zurückwechseln kannst.

### Über das Importfenster

1. Importiere die neuere Kartendatei wie gewohnt (Schritte oben).
2. Passt sie zu einem vorhandenen Charakter, hält der Import bei **Bereits in deiner Bibliothek** an. Marinara erkennt Karten, die von derselben Seite im Card browser heruntergeladen wurden oder denselben Namen und Ersteller haben. Unter jeder Auswahl steht der Grund.
3. Wähl für jede Karte eine Möglichkeit:
   - **„Name“ aktualisieren**: diesen Charakter direkt aktualisieren (Standard).
   - **Anderen Charakter aktualisieren…**: einen beliebigen Charakter aus einer Liste wählen. Nutze das für eine Karte, die auf einem anderen Weg kam, etwa von einer Website über SillyTavern nach Marinara, sodass Name oder Ersteller nicht mehr übereinstimmen.
   - **Als neuen Charakter hinzufügen**: beide behalten.
   - **Diese Karte überspringen**: die Karte auslassen.
4. Wähle, ob du **Bild der neuen Karte verwenden** möchtest und was mit den **Notizen des Erstellers** geschieht (siehe unten).
5. Klick auf **Weiter**. Hat die Karte ein eingebautes Lorebook, fragt der nächste Schritt wie gewohnt danach. Das verknüpfte Lorebook eines aktualisierten Charakters bekommt die neuen Einträge, statt ein zweites Mal kopiert zu werden.
6. Das Fenster schließt sich, und eine Meldung sagt `Updated "Name". Its old card is in Version history.` Hast du eine Karte übersprungen, bleibt das Fenster offen und zeigt die Ergebnisse.

### Über den Charakter-Editor

1. Öffne den Charakter und speichere zuerst alle Änderungen.
2. Klick neben **Speichern** auf **…** (**Weitere Aktionen**) und wähle **Aus Kartendatei aktualisieren…**.
3. Wähl die neuere Karte (.png, .json oder .charx), prüfe die Auswahl und klick auf **Aktualisieren**.

Bei einem Charakter aus dem [Card browser](bot-browser.md) bietet dasselbe Menü **Nach Update suchen**. Es öffnet die Seite dieser Karte im Card browser, wo du die neuere Version vergleichen und importieren kannst.

### Notizen des Erstellers

Die Notizen des Erstellers sind Anmerkungen des Autors zur Karte; manche hinterlegen dort eigenes CSS. Wähl eine Möglichkeit:

| Auswahl | Was passiert |
| --- | --- |
| **Zusammenführen: meine behalten, Änderungen des Autors ergänzen** (Standard) | Dein Text und CSS bleiben erhalten. Vom Autor hinzugefügte Zeilen werden vor deinem ersten Style-Block eingefügt. Vom Autor entfernte Zeilen fallen weg, sofern du sie nicht geändert hast. Hast du die Notizen nie bearbeitet, werden sie einfach durch die der neuen Karte ersetzt. |
| **Anmerkungen der Karte verwenden** | Deine Notizen werden durch die der Karte ersetzt. |
| **Meine behalten** | Deine Notizen bleiben genau so, wie sie sind. |

Wenn Marinara keine Kopie der ursprünglichen Notizen der Karte hat, werden beim ersten Zusammenführen nur Zeilen ergänzt, die du noch nicht hast.

### Ein Update rückgängig machen

Öffne den Charakter, such im Bereich **Card details** den **Versionsverlauf** und stelle die Version vor dem Update wieder her. Siehe [Versionsverlauf](creating-and-editing-characters.md#version-history).

## Einen Charakter exportieren

1. Öffne den Charakter im Editor.
2. Klick in der Kopfzeile auf **…** und dann auf **Export character** (Charakter exportieren). Das Fenster **Export character** öffnet sich.
3. Wähl ein Format. Marinara lädt die Datei herunter.

| Format | Was du bekommst | Am besten für |
| --- | --- | --- |
| **Marinara native** | Eine `.marinara.json`-Datei mit Marinara-Metadaten, Sprites, Galeriebildern und angehängten Lorebooks. | Einen Charakter mit allen Details zwischen Marinara-Installationen umziehen. |
| **Compatible JSON** | Eine einfache Kartendatei, die andere Apps lesen können. Marinara-eigene Extras wie Sprites und Galeriebilder fehlen darin. | Andere Apps, die JSON-Karten lesen. |
| **Compatible PNG card** | Ein Kartenbild mit den Daten im Bild. Es enthält deine Sprites, aber keine Galeriebilder. | Apps und Seiten, die eine PNG-Karte erwarten, etwa SillyTavern, Chub und Risu. |

Beide **Compatible**-Formate hängen nicht leere Felder **Backstory** (Vorgeschichte) und **Appearance** (Aussehen) an die normale **Description** an, damit andere Apps diese Angaben behalten. Deine gespeicherte Karte ändert sich nicht.

Alle drei Formate behalten das Feld **Title / comment** des Charakters, die kurze Notiz unter seinem Namen. Wenn du oder jemand, mit dem du die Karte teilst, die Datei als neuen Charakter in Marinara importiert, hat der neue Charakter dieselbe Notiz. Andere Apps ignorieren sie.

Das [Player setup](interactive-onboarding.md) einer Karte bleibt bei **Marinara native** und **Compatible PNG card** erhalten. So stellt die Karte ihre Fragen weiterhin, wenn jemand sie in Marinara importiert. **Compatible JSON** lässt es weg.

<a id="export-many-characters-at-once"></a>
## Viele Charaktere auf einmal exportieren

1. Klick in der oberen Navigationsleiste auf **Characters** (oder zuerst auf **More**, falls der Eintrag nicht angezeigt wird).
2. Klick in der Werkzeugleiste auf **Import / Export** und dann auf **Export** (Exportieren), und hake die gewünschten Charaktere an.
3. Klick auf **Export (N)**. Das Fenster **Export character** (Charakter exportieren) öffnet sich.
4. Wähle ein Format. Marinara lädt ein ZIP mit einer Datei pro Charakter in diesem Format herunter: `marinara-characters.zip`, `compatible-characters.zip` oder `compatible-png-characters.zip`.

Ist nur ein Charakter ausgewählt, erhältst du dessen Datei ohne ZIP. Weitere Wege, Charaktere auszuwählen, stehen unter [Die Charakter-Bibliothek organisieren](library-organization.md#export-or-delete-many-characters).

<a id="import-and-export-personas"></a>
## Personas importieren und exportieren

Personas verwenden denselben Importer und dieselben Exportformate wie Charaktere.

- **Importieren**: Klick im Panel **Personas** auf **Import / Export** und dann auf **Import**. Das Fenster **Import persona** (Persona importieren) nimmt dieselben Dateitypen und Optionen wie **Import character** an und fügt jede Karte deinen Personas hinzu.
- **Eine Persona exportieren**: Öffne sie, klick auf **…** (**Weitere Aktionen**) und dann auf **Persona exportieren**. Das Fenster **Persona exportieren** bietet **Marinara native**, **Compatible JSON** und **Compatible PNG card** an. **Marinara native** bewahrt alle Marinara-Persona-Details, Sprites, Galeriebilder und angehängten Lorebooks.
- **Mehrere exportieren**: Klick im Panel **Personas** auf **Import / Export** und dann auf **Export**. Hake die Personas an und klick auf **Export (N)**. Du erhältst ein ZIP mit einer Datei pro Persona im gewählten Format.

Wie du eine Charakterkarte als Persona nutzt oder umgekehrt, steht unter [Eine Karte zwischen Characters und Personas verschieben](personas.md#move-a-card-between-characters-and-personas).

## Verwandte Anleitungen

- [Charaktere anlegen und bearbeiten](creating-and-editing-characters.md)
- [Card browser: Charaktere finden und importieren](bot-browser.md)
- [Personas](personas.md)
- [Aus SillyTavern importieren](../data/importing-from-sillytavern.md)
